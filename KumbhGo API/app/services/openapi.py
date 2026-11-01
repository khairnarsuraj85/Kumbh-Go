"""OpenAPI descriptions generated from the registered routes and persisted schemas."""

import re
from flask import current_app
from apispec import APISpec
from apispec.ext.marshmallow import MarshmallowPlugin
from sqlalchemy import Boolean, Integer, Float, DateTime, Date, JSON
from ..extensions import db
from ..schemas.auth import RegisterSchema, LoginSchema, OtpSendSchema, OtpVerifySchema


def specification():
    spec = APISpec(
        title="Kumbh Mitra API",
        version="1.0.0",
        openapi_version="3.0.3",
        plugins=[MarshmallowPlugin()],
    )
    spec.components.security_scheme(
        "bearerAuth", {"type": "http", "scheme": "bearer", "bearerFormat": "JWT"}
    )
    spec.components.security_scheme(
        "refreshCookie",
        {"type": "apiKey", "in": "cookie", "name": "refresh_token_cookie"},
    )
    for name, schema in (
        ("Register", RegisterSchema),
        ("Login", LoginSchema),
        ("OtpSend", OtpSendSchema),
        ("OtpVerify", OtpVerifySchema),
    ):
        spec.components.schema(name, schema=schema)
    spec.components.schema(
        "CreateRestaurantOrder",
        {
            "type": "object",
            "required": ["items", "idempotency_key"],
            "additionalProperties": False,
            "properties": {
                "idempotency_key": {
                    "type": "string",
                    "minLength": 8,
                    "maxLength": 100,
                },
                "payment_method": {
                    "type": "string",
                    "enum": ["pay_at_restaurant", "razorpay"],
                    "default": "pay_at_restaurant",
                },
                "items": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": 20,
                    "items": {
                        "type": "object",
                        "required": ["menu_item_id", "quantity"],
                        "additionalProperties": False,
                        "properties": {
                            "menu_item_id": {"type": "string", "maxLength": 36},
                            "quantity": {
                                "type": "integer",
                                "minimum": 1,
                                "maximum": 20,
                            },
                        },
                    },
                },
            },
        },
    )
    spec.components.schema(
        "UpdateRestaurantOrderStatus",
        {
            "type": "object",
            "required": ["status"],
            "additionalProperties": False,
            "properties": {
                "status": {
                    "type": "string",
                    "enum": [
                        "accepted",
                        "preparing",
                        "ready",
                        "completed",
                        "cancelled",
                        "rejected",
                    ],
                }
            },
        },
    )
    spec.components.schema(
        "VerifyRazorpayPayment",
        {
            "type": "object",
            "required": ["razorpay_order_id", "razorpay_payment_id", "razorpay_signature"],
            "additionalProperties": False,
            "properties": {
                "razorpay_order_id": {"type": "string"},
                "razorpay_payment_id": {"type": "string"},
                "razorpay_signature": {"type": "string"},
            },
        },
    )
    spec.components.schema(
        "VerifyStoreSubscriptionPurchase",
        {
            "type": "object",
            "required": ["store", "product_id", "purchase_token"],
            "additionalProperties": False,
            "properties": {
                "store": {"type": "string", "enum": ["apple", "google"]},
                "product_id": {"type": "string"},
                "purchase_token": {"type": "string", "writeOnly": True},
            },
        },
    )
    spec.components.schema(
        "LinkRazorpayAccount",
        {
            "type": "object",
            "required": ["linked_account_id"],
            "additionalProperties": False,
            "properties": {"linked_account_id": {"type": "string", "pattern": "^acc_[A-Za-z0-9]{6,40}$"}},
        },
    )
    hidden = {
        "password_hash",
        "code_hash",
        "refresh_jti",
        "token",
        "idempotency_key",
        "request_hash",
        "razorpay_account_id",
        "purchase_token_hash",
        "refund_idempotency_key",
        "last_notification_id",
    }
    public_endpoints = {
        "partners.partner_catalog",
        "journeys.options",
        "partner_services.services",
        "partner_services.service_detail",
        "public_bus_partners.public_routes",
        "public_bus_partners.public_route_detail",
        "public_bus_partners.public_services",
        "public_bus_partners.public_trips",
        "public_guides.public_guides",
        "public_guides.public_guide_detail",
    }
    for mapper in db.Model.registry.mappers:
        model = mapper.class_
        if model.__name__ in {
            "AuthSession",
            "OtpChallenge",
            "PushDevice",
            "PushDelivery",
            "AuditEvent",
        }:
            continue
        properties = {}
        for column in model.__table__.columns:
            if column.name in hidden:
                continue
            ctype = column.type
            prop = (
                {"type": "boolean"}
                if isinstance(ctype, Boolean)
                else {"type": "integer", "minimum": 0}
                if isinstance(ctype, Integer)
                else {"type": "number"}
                if isinstance(ctype, Float)
                else {"type": "string", "format": "date-time"}
                if isinstance(ctype, DateTime)
                else {"type": "string", "format": "date"}
                if isinstance(ctype, Date)
                else {"type": "object", "additionalProperties": True}
                if isinstance(ctype, JSON)
                else {"type": "string"}
            )
            if isinstance(ctype, JSON) and column.name in {
                "images",
                "photos",
                "documents",
                "stops",
                "scheduled_times",
            }:
                prop = {"type": "array", "items": {"type": "string"}}
            if column.name in {
                "id",
                "user_id",
                "owner_id",
                "created_at",
                "updated_at",
                "business_id",
            }:
                prop["readOnly"] = True
            prop["nullable"] = column.nullable
            properties[column.name] = prop
        spec.components.schema(
            model.__name__, {"type": "object", "properties": properties}
        )
    spec.components.schema(
        "Error",
        {
            "type": "object",
            "properties": {
                "success": {"type": "boolean", "example": False},
                "error": {
                    "type": "object",
                    "properties": {
                        "code": {"type": "string"},
                        "message": {"type": "string"},
                        "fields": {"type": "object"},
                    },
                },
            },
        },
    )
    bodies = {
        "auth.register": "Register",
        "auth.login": "Login",
        "auth.otp_send": "OtpSend",
        "auth.otp_verify": "OtpVerify",
        "business.register_business": "Business",
        "business.update_business": "Business",
        "users.update_me": "User",
        "users.save_place": "SavedPlace",
        "operations.create_booking": "Booking",
        "operations.report_lost_found": "LostFoundItem",
        "admin.create_update": "KumbhUpdate",
        "admin.patch_update": "KumbhUpdate",
        "admin.create_emergency": "EmergencyContact",
        "admin.patch_emergency": "EmergencyContact",
        "management.add_menu": "MenuItem",
        "management.add_room": "Room",
        "management.review": "Review",
        "management.driver_profile": "DriverProfile",
        "restaurant_orders.create_restaurant_order": "CreateRestaurantOrder",
        "restaurant_orders.update_partner_restaurant_order_status": "UpdateRestaurantOrderStatus",
        "payments.verify_restaurant_payment": "VerifyRazorpayPayment",
        "payments.verify_partner_store_purchase": "VerifyStoreSubscriptionPurchase",
        "payments.set_restaurant_route_account": "LinkRazorpayAccount",
    }
    point = {
        "type": "object",
        "required": ["latitude", "longitude"],
        "properties": {
            "latitude": {"type": "number", "minimum": -90, "maximum": 90},
            "longitude": {"type": "number", "minimum": -180, "maximum": 180},
        },
    }
    for rule in current_app.url_map.iter_rules():
        if (
            not rule.rule.startswith("/api/v1")
            or rule.endpoint.startswith("static")
            or "/docs" in rule.rule
            or "/openapi" in rule.rule
        ):
            continue
        path = re.sub(
            r"<(?:[^:>]+:)?([^>]+)>", r"{\1}", rule.rule.removeprefix("/api/v1")
        )
        operations = {}
        for method in sorted(rule.methods - {"HEAD", "OPTIONS"}):
            protected = rule.endpoint.split(".")[0] not in {
                "health",
                "public",
            } and rule.endpoint not in {
                "auth.register",
                "auth.login",
                "auth.otp_send",
                "auth.otp_verify",
                "operations.estimate_ride",
                "operations.nearby_drivers",
                "operations.lost_found",
                "operations.lost_found_item",
                "uploads.download",
            } and rule.endpoint not in public_endpoints
            if rule.endpoint in {
                "payments.razorpay_webhook",
                "payments.apple_store_notification",
                "payments.google_play_notification",
            }:
                protected = False
            if rule.endpoint == "auth.csrf":
                security = [{"refreshCookie": []}]
            elif rule.endpoint == "auth.refresh":
                security = [{"bearerAuth": []}, {"refreshCookie": []}]
            elif rule.endpoint == "uploads.download":
                # Public photos allow anonymous reads; private documents require
                # the owning partner or an administrator's bearer token.
                security = [{"bearerAuth": []}, {}]
            else:
                security = [{"bearerAuth": []}] if protected else []
            operation = {
                "summary": rule.endpoint.split(".")[-1].replace("_", " ").capitalize(),
                "operationId": rule.endpoint + "." + method.lower(),
                "tags": [rule.endpoint.split(".")[0]],
                "security": security,
                "parameters": [
                    {
                        "name": arg,
                        "in": "path",
                        "required": True,
                        "schema": {"type": "string"},
                    }
                    for arg in sorted(rule.arguments)
                ],
                "responses": {
                    "200": {
                        "description": "Success envelope: success, data, message; collections also include pagination"
                    },
                    **{
                        str(code): {
                            "description": name,
                            "content": {
                                "application/json": {
                                    "schema": {"$ref": "#/components/schemas/Error"}
                                }
                            },
                        }
                        for code, name in (
                            (400, "Invalid request"),
                            (401, "Authentication required"),
                            (403, "Role or ownership denied"),
                            (404, "Resource not found"),
                            (409, "Conflict or unavailable inventory"),
                            (429, "Rate limited"),
                            (503, "Provider unavailable"),
                        )
                    },
                },
            }
            if method == "GET":
                operation["parameters"] += [
                    {
                        "name": name,
                        "in": "query",
                        "schema": {
                            "type": "integer",
                            "minimum": 1,
                            "maximum": 100 if name == "limit" else 2147483647,
                            "default": 20 if name == "limit" else 1,
                        },
                    }
                    for name in ("page", "limit")
                ]
                if rule.endpoint.startswith("public."):
                    operation["parameters"] += [
                        {
                            "name": name,
                            "in": "query",
                            "schema": {"type": "string"},
                            "description": desc,
                        }
                        for name, desc in (
                            ("q", "Search phrase"),
                            ("category", "Resource category"),
                            ("latitude", "Latitude"),
                            ("longitude", "Longitude"),
                            (
                                "radius",
                                "Kilometres; 0 < radius <= 100, requires both coordinates",
                            ),
                            ("min_price", "Non-negative INR"),
                            ("max_price", "Non-negative INR"),
                            ("pure_veg", "true or false"),
                            (
                                "open_now",
                                "true or false; weekly hours use Asia/Kolkata",
                            ),
                            ("sort", "name, distance or price"),
                            ("check_in", "Timezone-qualified ISO-8601 timestamp"),
                            ("check_out", "Timezone-qualified ISO-8601 timestamp"),
                        )
                    ]
            if method in {"POST", "PUT", "PATCH"}:
                bodyless_order_cancel = (
                    rule.endpoint == "restaurant_orders.cancel_customer_restaurant_order"
                )
                bodyless_payment_create = rule.endpoint == "payments.create_restaurant_payment_order"
                schema = (
                    {"$ref": "#/components/schemas/" + bodies[rule.endpoint]}
                    if rule.endpoint in bodies
                    else {"type": "object"}
                )
                if rule.endpoint in {
                    "operations.estimate_ride",
                    "operations.request_ride",
                }:
                    schema = {
                        "type": "object",
                        "required": ["pickup", "destination"],
                        "properties": {"pickup": point, "destination": point},
                    }
                if rule.endpoint in {
                    "management.booking_status",
                    "management.driver_status",
                }:
                    schema = {
                        "type": "object",
                        "required": ["status"],
                        "properties": {"status": {"type": "string"}},
                    }
                if rule.endpoint == "management.set_availability":
                    schema = {
                        "type": "object",
                        "required": ["date", "available"],
                        "properties": {
                            "date": {"type": "string", "format": "date"},
                            "available": {"type": "integer", "minimum": 0},
                        },
                    }
                if rule.endpoint == "management.register_device":
                    schema = {
                        "type": "object",
                        "required": ["token"],
                        "properties": {
                            "token": {
                                "type": "string",
                                "example": "ExponentPushToken[device-token]",
                            }
                        },
                    }
                if not bodyless_order_cancel and not bodyless_payment_create:
                    operation["requestBody"] = {
                        "content": {"application/json": {"schema": schema}}
                    }
                if method == "POST" and rule.endpoint in {
                    "restaurant_orders.create_restaurant_order",
                }:
                    operation["responses"]["201"] = {
                        "description": "Created; data contains the persisted resource"
                    }
            if rule.endpoint == "uploads.upload":
                operation["requestBody"] = {
                    "required": True,
                    "content": {
                        "multipart/form-data": {
                            "schema": {
                                "type": "object",
                                "required": ["file", "purpose"],
                                "properties": {
                                    "file": {"type": "string", "format": "binary"},
                                    "purpose": {
                                        "type": "string",
                                        "enum": [
                                            "photo",
                                            "lost_found",
                                            "business_document",
                                        ],
                                    },
                                },
                            }
                        }
                    },
                }
            if rule.endpoint == "auth.refresh":
                operation["parameters"] += [
                    {
                        "name": "X-CSRF-TOKEN",
                        "in": "header",
                        "schema": {"type": "string"},
                        "description": "Required with refresh cookie",
                    },
                    {
                        "name": "X-Client-Platform",
                        "in": "header",
                        "schema": {"type": "string", "enum": ["web", "android", "ios"]},
                    },
                ]
            operations[method.lower()] = operation
        spec.path(path=path, operations=operations)
    result = spec.to_dict()
    result["servers"] = [{"url": "/api/v1"}]
    return result
