# Partner feature map

- `auth`: partner session and role boundary
- `onboarding`: registration and verification workflow
- `business`: owned business profile and approval status
- `services`: capability-specific services and inventory
- `availability`: open/closed and capacity updates
- `bookings`: accept, reject, cancel and complete operations
- `requests`: ride and service requests
- `notifications`: partner updates
- `offers`: future marketplace promotion boundary
- `analytics`: server-provided metrics only
- `profile` and `support`: partner identity and issue reporting

Every partner mutation must be validated by KumbhGo API against ownership and role. The mobile app never grants itself business permissions.
