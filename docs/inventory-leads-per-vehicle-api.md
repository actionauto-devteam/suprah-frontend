# Inventory leads per vehicle — proposed API

The All Inventory work screen needs a precise list of CRM leads for one car, plus a newest-lead timestamp for the row badge. Today the backend can count leads and search them, but it cannot list leads by vehicle.

## What exists today

| Need | Current behavior |
| --- | --- |
| Lead count on a vehicle | `GET /api/vehicles?all=true&includeMetrics=true&metricsOnly=true` returns `leadCount`. `leadCountStage` matches **`Lead.vehicle.vin` to `Vehicle.vin` only**. `vehicleId` and stock are not used. |
| Lead list | `GET /api/leads?search=<vin or stock>` substring-matches name, email, phone, source, `vehicle.vin`, and `vehicle.stock`. There is no `vehicleId`, `vin`, or `stock` filter. |
| Attach a car to a lead | `PATCH /api/leads/:id/details` with `{ vehicleId }`. |
| One lead’s cars | `GET /api/leads/:id/vehicle-preview`. |

Until the endpoints below ship, the frontend:

1. Shows the badge from the existing `leadCount` metrics call.
2. Tries the proposed endpoints first.
3. If those return **404**, hides newest-lead age, and loads the tap-through list with `GET /api/leads?search=` plus a client-side VIN / stock / `vehicleId` match.

## Proposed: list leads for one vehicle

- **Method:** `GET`
- **Path:** `/api/vehicles/:id/leads`
- **Auth:** staff JWT (`super_admin`, `admin`, `employee`) with organization context. Same gate as `GET /api/vehicles`.
- **Permissions:** CRM lead visibility rules still apply. A salesperson should see the same leads they can open on `/crm/leads`.

### Query

| Param | Type | Default | Notes |
| --- | --- | --- | --- |
| `page` | number | `1` | |
| `limit` | number | `50` | Max `100` |
| `status` | string | omitted | Optional CRM status filter |
| `includeClosed` | boolean | `false` | When false, omit sold / lost / combined leads |

### Match order

A lead belongs to the vehicle when any of these is true, in this order:

1. `lead.vehicleId` equals the vehicle `_id`
2. `lead.vehicle.vin` equals `vehicle.vin` (case-insensitive)
3. `lead.vehicle.stock` equals `vehicle.stockNumber` (case-insensitive)

Scope every match to the caller’s organization. Do not count combined leads (`combinedInto.leadId`).

### Response

```json
{
  "statusCode": 200,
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
  },
  "message": "Vehicle leads"
}
```

`lastContactAt` should be `followUp.lastActivityAt`, then `followUp.lastCustomerActivityAt`, then `updatedAt`.

`match` is `vehicleId`, `vin`, or `stock`.

## Proposed: badge summaries for the current page

The list view needs newest-lead age without opening every row.

- **Method:** `GET`
- **Path:** `/api/vehicles/lead-summaries`
- **Auth / permissions:** same as the list endpoint

### Query

| Param | Type | Notes |
| --- | --- | --- |
| `ids` | comma-separated vehicle ids | Required. Max 50 ids (one inventory page). |

### Response

```json
{
  "statusCode": 200,
  "data": {
    "summaries": [
      {
        "vehicleId": "665f0c2a9b1e4a0012ab34cd",
        "leadCount": 3,
        "newestLeadAt": "2026-12-18T16:04:00.000Z"
      }
    ]
  },
  "message": "Vehicle lead summaries"
}
```

Use the same match rules as `GET /api/vehicles/:id/leads`. Prefer this count over the VIN-only `leadCountStage` once it ships, so stock-linked and `vehicleId`-linked leads are included.

## Error cases

| Status | Meaning |
| --- | --- |
| `401` | Not signed in |
| `403` | Not staff, or no CRM access |
| `404` | Vehicle not in this organization, **or** the route is not deployed yet. The frontend treats 404 as “proposed endpoint missing” and falls back. |
| `400` | Bad `ids` / pagination |

## Why a backend change is still needed

`leadCount` already exists, so the badge can show a number today. Newest-lead age and a clean tap-through list need these endpoints because:

- VIN-only counts miss leads linked by `vehicleId` or stock.
- `GET /api/leads?search=` can return unrelated people whose name or phone contains the same characters.
- Search is paginated and is not organization-safe for VIN collisions across rooftops if a future leads query is widened.
