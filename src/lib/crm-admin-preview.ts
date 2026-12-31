import type { CrmLocation, CrmLocationAssignmentCounts, CrmLocationHistoryEntry } from "@/lib/crmLocations"

export const PREVIEW_CRM_LOCATIONS: CrmLocation[] = [
  {
    id: "loc-orem",
    code: "orem",
    name: "Orem",
    aliases: ["Orem UT", "Action Auto Orem"],
    stockPrefixes: ["M"],
    streetAddress: "100 Example Blvd",
    city: "Orem",
    state: "UT",
    zip: "84057",
    phone: "8015550100",
    hasAddress: true,
    status: "active",
    revision: 4,
    updatedByName: "Alex Admin",
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-12-20T12:00:00.000Z",
  },
  {
    id: "loc-lehi",
    code: "lehi",
    name: "Lehi",
    aliases: ["Lehi UT"],
    stockPrefixes: ["L"],
    streetAddress: "",
    city: "",
    state: "",
    zip: "",
    phone: "",
    hasAddress: false,
    status: "active",
    revision: 2,
    updatedByName: "Alex Admin",
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-12-18T12:00:00.000Z",
  },
]

export const PREVIEW_ASSIGNMENT_COUNTS: CrmLocationAssignmentCounts = {
  agents: { total: 12, withAssignedStore: 9, withoutAssignedStore: 3 },
  locations: { active: 2, withAddress: 1, withoutAddress: 1 },
}

export const PREVIEW_LOCATION_HISTORY: CrmLocationHistoryEntry[] = [
  {
    id: "hist-1",
    action: "updated",
    revision: 4,
    before: { name: "Orem", aliases: ["Orem UT"], stockPrefixes: ["M"], status: "active" },
    after: { name: "Orem", aliases: ["Orem UT", "Action Auto Orem"], stockPrefixes: ["M"], streetAddress: "100 Example Blvd", city: "Orem", state: "UT", zip: "84057", phone: "8015550100", status: "active" },
    actorName: "Alex Admin",
    actorRole: "admin",
    createdAt: "2026-12-20T12:00:00.000Z",
  },
]

export const PREVIEW_EDIT_USER = {
  _id: "user-jordan",
  fullName: "Jordan Lee",
  email: "jordan.lee@example.com",
  role: "employee",
  department: "SalesAndFinance",
  assignedLocationId: "loc-orem",
}
