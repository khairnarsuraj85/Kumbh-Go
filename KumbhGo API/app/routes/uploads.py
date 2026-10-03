import io
import warnings
from pathlib import Path
from flask import Blueprint, current_app, request, send_file
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader, PdfWriter
from pypdf.errors import PyPdfError
from .. import response, error_response
from ..extensions import db, limiter
from ..models import User
from ..models.security import Upload, uid
from ..services.providers import store_file, read_file
from ..utils.api import auth_required

uploads_bp = Blueprint("uploads", __name__, url_prefix="/api/v1/uploads")


@uploads_bp.post("")
@auth_required()
@limiter.limit("20 per hour")
def upload():
    file = request.files.get("file")
    purpose = request.form.get("purpose", "photo")
    if (
        not file
        or not file.filename
        or purpose not in {"photo", "lost_found", "business_document"}
    ):
        return error_response(
            "VALIDATION_ERROR", "A file and valid purpose are required", 400
        )
    data = file.read(current_app.config["UPLOAD_MAX_BYTES"] + 1)
    if not data or len(data) > current_app.config["UPLOAD_MAX_BYTES"]:
        return error_response("VALIDATION_ERROR", "File is empty or too large", 413)
    extension = Path(file.filename).suffix.lower()
    mime = file.mimetype
    try:
        if purpose == "business_document":
            if (
                extension != ".pdf"
                or mime != "application/pdf"
                or not data.startswith(b"%PDF-")
            ):
                raise ValueError
            reader = PdfReader(io.BytesIO(data), strict=True)
            if reader.is_encrypted or len(reader.pages) > 50:
                raise ValueError
            # Reject active content rather than trusting extensions or client MIME.
            forbidden = (
                b"/JavaScript",
                b"/JS",
                b"/Launch",
                b"/EmbeddedFile",
                b"/OpenAction",
                b"/AA",
                b"/AcroForm",
            )
            if any(key in data for key in forbidden) or any(
                key in reader.trailer["/Root"]
                for key in ("/OpenAction", "/AA", "/AcroForm", "/Names")
            ):
                raise ValueError
            writer = PdfWriter()
            for page in reader.pages:
                if "/Annots" in page:
                    del page["/Annots"]
                if "/AA" in page:
                    del page["/AA"]
                writer.add_page(page)
            output = io.BytesIO()
            writer.write(output)
            data, mime, extension = output.getvalue(), "application/pdf", ".pdf"
        else:
            types = {
                ".jpg": "image/jpeg",
                ".jpeg": "image/jpeg",
                ".png": "image/png",
                ".webp": "image/webp",
            }
            if types.get(extension) != mime:
                raise ValueError
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(io.BytesIO(data)) as photo:
                    if photo.width * photo.height > 20_000_000 or photo.format not in {
                        "JPEG",
                        "PNG",
                        "WEBP",
                    }:
                        raise ValueError
                    photo.load()
                    # Re-encoding strips EXIF (including location), trailing content and metadata.
                    output = io.BytesIO()
                    photo.convert("RGB").save(output, format="JPEG", quality=90)
                    data, mime, extension = output.getvalue(), "image/jpeg", ".jpg"
    except (
        ValueError,
        OSError,
        PyPdfError,
        UnidentifiedImageError,
        Image.DecompressionBombError,
        Image.DecompressionBombWarning,
    ):
        return error_response(
            "VALIDATION_ERROR", "File contents do not match an allowed safe format", 400
        )
    if len(data) > current_app.config["UPLOAD_MAX_BYTES"]:
        return error_response("VALIDATION_ERROR", "Processed file is too large", 413)
    item = Upload(
        owner_id=get_jwt_identity(),
        storage_key=uid() + extension,
        mime_type=mime,
        size=len(data),
        purpose=purpose,
        is_public=purpose != "business_document",
    )
    store_file(item.storage_key, data, mime)
    db.session.add(item)
    db.session.commit()
    return response(item.public(), "File stored", 201)


@uploads_bp.get("/<upload_id>")
def download(upload_id):
    item = db.session.get(Upload, upload_id)
    if not item:
        return error_response("NOT_FOUND", "Upload not found", 404)
    if not item.is_public:
        verify_jwt_in_request()
        user = db.session.get(User, get_jwt_identity())
        if item.owner_id != user.id and user.role not in {"admin", "super_admin"}:
            return error_response("FORBIDDEN", "This file is private", 403)
    result = send_file(
        io.BytesIO(read_file(item.storage_key)),
        mimetype=item.mime_type,
        as_attachment=not item.is_public,
        download_name=item.storage_key,
    )
    result.headers["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return result
