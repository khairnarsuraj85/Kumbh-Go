# Customer feature map

Each feature owns its API contract and future screens/hooks. The first implementation pass keeps external integrations honest:

- `discovery`: food, stays, parking, places and bus list contracts
- `search`: location-aware global search
- `rickshaw`: meter-aware fare estimation and ride boundary
- `bookings`: capability-gated reservation boundary
- `kumbh`: update metadata and source status
- `emergency`: verified emergency listings only
- `auth`, `profile`, `notifications`, `saved-places`, `lost-found`

Map rendering, GPS permissions, push delivery, payment, and live provider feeds must be added behind these boundaries when their dependencies are selected.
