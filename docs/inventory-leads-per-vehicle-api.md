# Inventory leads per vehicle

The All Inventory work screen uses a dedicated leads-by-vehicle contract. The backend branch is `cursor/inventory-leads-per-vehicle` and is not deployed yet. Until those routes exist in production, the frontend keeps a 404 fallback.

## Auth

Both endpoints use the normal inventory staff auth: `super_admin`, `admin`, or `employee`, with organization context. Same gate as `GET /api/vehicles`.

## List leads for one vehicle

- **Method:** `GET`
- **Path:** `/api/vehicles/:id/leads`

### Query

| Param | Type | Default | Notes |
| --- | --- | --- | --- |
| `page` | number | `1` | |
| `limit` | number | `50` | Max `100` |
| `status` | string | omitted | Optional CRM status filter |
| `includeClosed` | boolean | `false` | Closed leads are excluded by default, so the badge count equals the list |

### Response

```json
{
  "data": {
    "vehicleId": "665f0c2a9b1e4a0012ab34cd",
    "stockNumber": "P1234",
    "vin": "1HGCM82633A004352",
    "leadCount": 3,
    "newestLeadAt": "2026-12-18T16:04:00.000Z",
    "page": 1,
    "limit": 50,
    "total": 3,
    "leads": [
      {
        "id": "665f0c2a9b1e4a0012ab99aa",
        "firstName": "Alex",
        "lastName": "Rivera",
        "source": "Cars.com",
        "status": "Working",
        "assignedTo": "665f0c2a9b1e4a0012ab11bb",
        "salesperson": "Jordan Hale",
        "phone": "8015550100",
        "createdAt": "2026-12-18T16:04:00.000Z",
        "lastContactAt": "2026-12-18T18:22:00.000Z",
        "match": "vehicleId"
      }
    ]
  }
}
```

`match` is `vehicleId`, `vin`, or `stock`.

## Badge summaries

- **Method:** `GET`
- **Path:** `/api/vehicles/lead-summaries`
- **Query:** `ids` — comma-separated vehicle ids, max 50 per request. The client chunks larger lists into groups of 50 or fewer.

```json
{
  "data": {
    "summaries": [
      {
        "vehicleId": "665f0c2a9b1e4a0012ab34cd",
        "leadCount": 3,
        "newestLeadAt": "2026-12-18T16:04:00.000Z"
      }
    ]
  }
}
```

Missing vehicles are omitted from `summaries`. The client treats an omitted requested id as `leadCount: 0` and `newestLeadAt: null`.

## 404 fallback

If either route returns 404 because it is not deployed yet:

1. The badge keeps the existing VIN-based `leadCount` from `GET /api/vehicles?includeMetrics=true&metricsOnly=true`.
2. Newest-lead age stays hidden.
3. The tap-through list uses `GET /api/leads?search=` plus a client-side VIN / stock / `vehicleId` match.
