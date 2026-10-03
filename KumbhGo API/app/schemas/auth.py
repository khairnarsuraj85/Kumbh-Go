from marshmallow import Schema, fields, validate

phone = validate.Regexp(
    r"^\+?[1-9][0-9]{9,14}$", error="Use an international phone number"
)


class RegisterSchema(Schema):
    name = fields.String(required=True, validate=validate.Length(min=1, max=120))
    phone = fields.String(required=True, validate=phone)
    email = fields.Email(load_default=None, allow_none=True)
    password = fields.String(required=True, validate=validate.Length(min=12, max=128))
    language = fields.String(
        load_default="en-IN", validate=validate.OneOf(["en-IN", "hi-IN", "mr-IN"])
    )
    account_type = fields.String(
        load_default="user", validate=validate.OneOf(["user", "business_owner"])
    )


class LoginSchema(Schema):
    phone = fields.String(required=True, validate=phone)
    password = fields.String(required=True, validate=validate.Length(min=1, max=128))


class OtpSendSchema(Schema):
    phone = fields.String(required=True, validate=phone)


class OtpVerifySchema(OtpSendSchema):
    challenge_id = fields.UUID(required=True)
    code = fields.String(required=True, validate=validate.Regexp(r"^[0-9]{6}$"))
