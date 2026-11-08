import io
import warnings
from pathlib import Path
from flask import Blueprint, current_app, request, send_file
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from werkzeug.exceptions import Conflict, NotFound
from PIL import Image, UnidentifiedImageError
from pypdf import PdfReader, PdfWriter
from pypdf.errors import PyPdfError
from sqlalchemy.exc import SQLAlchemyError
from .. import response, error_response
from ..extensions import db, limiter
from ..models import Business, Hotel, LostFoundItem, Parking, Restaurant, User
from ..models.catalog import MenuItem, Room
from ..models.security import Upload, uid
from ..models.partners import PartnerProfile
from ..services.providers import store_file, read_file, delete_file
from ..utils.api import auth_required

uploads_bp = Blueprint("uploads", __name__, url_prefix="/api/v1/uploads")


def photo_is_referenced(upload):
    path = f"/api/v1/uploads/{upload.id}"

    def matches(value):
        return isinstance(value, str) and (value == path or value.endswith(path))

    businesses = Business.query.filter_by(owner_id=upload.owner_id).all()
    business_ids = [item.id for item in businesses]
    if any(
        matches(value)
        for business in businesses
        for field in (business.photos, business.documents)
        for value in (field if isinstance(field, list) else [])
    ):
        return True
    hotels = Hotel.query.filter(Hotel.business_id.in_(business_ids)).all() if business_ids else []
    restaurants = Restaurant.query.filter(Restaurant.business_id.in_(business_ids)).all() if business_ids else []
    parking = Parking.query.filter(Parking.business_id.in_(business_ids)).all() if business_ids else []
    partner_profiles = PartnerProfile.query.filter_by(user_id=upload.owner_id).all()
    if any(
        profile.common.get("profile_photo") == upload.id
        or matches(profile.common.get("profile_photo"))
        for profile in partner_profiles
        if isinstance(profile.common, dict)
    ):
        return True
    for profile in partner_profiles:
        values = profile.details.get("facility_photos", []) if isinstance(profile.details, dict) else []
        if profile.verification_status != "APPROVED" or not parking:
            if any(matches(value) for value in (values if isinstance(values, list) else [])):
                return True
    parking = Parking.query.filter(Parking.business_id.in_(business_ids)).all() if business_ids else []
    if any(
        matches(value.get("url") if isinstance(value, dict) else value)
        for listing in [*hotels, *restaurants]
        for value in (listing.images if isinstance(listing.images, list) else [])
    ) or any(
        matches(value.get("url") if isinstance(value, dict) else value)
        for listing in parking
        for value in (listing.photos if isinstance(listing.photos, list) else [])
    ):
        return True
    hotel_ids = [item.id for item in hotels]
    restaurant_ids = [item.id for item in restaurants]
    if hotel_ids:
        rooms = Room.query.filter(Room.hotel_id.in_(hotel_ids)).all()
        if any(
            matches(value.get("url") if isinstance(value, dict) else value)
            for room in rooms
            for value in (room.images if isinstance(room.images, list) else [])
        ):
            return True
    if restaurant_ids:
        menu_items = MenuItem.query.filter(MenuItem.restaurant_id.in_(restaurant_ids)).all()
        if any(matches(item.image) for item in menu_items):
            return True
    lost_found_items = LostFoundItem.query.filter_by(user_id=upload.owner_id).all()
    return any(matches(item.photo_url) for item in lost_found_items)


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
    storage_key = item.storage_key
    store_file(storage_key, data, mime)
    db.session.add(item)
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        try:
            delete_file(storage_key)
        except Exception:
            current_app.logger.exception(
                "Could not remove upload %s after its database transaction failed",
                storage_key,
            )
        raise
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


@uploads_bp.delete("/<upload_id>")
@auth_required()
def delete_upload(upload_id):
    item = db.session.get(Upload, upload_id)
    if not item:
        raise NotFound("Upload not found")
    if item.owner_id != get_jwt_identity():
        return error_response("FORBIDDEN", "You do not own this upload", 403)
    if item.purpose != "photo" or not item.is_public:
        return error_response("FORBIDDEN", "Only your public photos may be deleted", 403)
    if photo_is_referenced(item):
        raise Conflict("Remove this photo from the business or menu before deleting it")
    storage_key = item.storage_key
    mime_type = item.mime_type
    content = read_file(storage_key)
    delete_file(storage_key)
    db.session.delete(item)
    try:
        db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        try:
            store_file(storage_key, content, mime_type)
        except Exception:
            current_app.logger.exception(
                "Could not restore upload %s after its database transaction failed",
                storage_key,
            )
        raise
    return response(None, "Photo deleted")
