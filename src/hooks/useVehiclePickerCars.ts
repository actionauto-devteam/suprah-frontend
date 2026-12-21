import * as React from "react"
import { keepPreviousData, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query"
import { apiClient } from "@/lib/api-client"
import { useAuth } from "@/providers/AuthProvider"
import type { Vehicle } from "@/types/inventory"

export const createVehicleFilters = () => ({
  search: "",
  make: undefined as string | undefined,
  model: undefined as string | undefined,
  status: "all",
  year: undefined as number | undefined,
  minPrice: undefined as number | undefined,
  maxPrice: undefined as number | undefined,
  minMileage: undefined as number | undefined,
  maxMileage: undefined as number | undefined,
  bodyStyle: undefined as string | undefined,
  location: undefined as string | undefined,
  sortBy: "make",
  sortOrder: "asc",
})

type ServerFilters = Omit<ReturnType<typeof createVehicleFilters>, "search">

/** Typing searches the cars already here, so it never asks the server again. */
const withoutSearch = (filters: ReturnType<typeof createVehicleFilters>): ServerFilters => {
  const rest: Partial<typeof filters> = { ...filters }
  delete rest.search
  return rest as ServerFilters
}

/**
 * Every car that matches the filters, once, with only what the picker shows
 * and searches (2026-12-22). Kept for 15 minutes, so opening the picker again
 * shows the cars at once while it checks for changes.
 */
const pickerCars = (filters: ServerFilters, { orgId, getToken }: Pick<ReturnType<typeof useAuth>, "orgId" | "getToken">) => queryOptions({
  // Per dealership, so signing in to another one never shows this one's cars.
  queryKey: ["vehicle-picker", orgId, filters],
  queryFn: async ({ signal }): Promise<Vehicle[]> => {
    const token = await getToken()
    const params = Object.fromEntries(
      Object.entries(filters).filter(([, value]) => value !== undefined && value !== "" && value !== "all"),
    )
    const response = await apiClient.get("/api/vehicles", {
      headers: { Authorization: `Bearer ${token}` },
      params: { ...params, all: "true", view: "picker" },
      signal,
    })
    const data = response.data?.data || response.data
    return Array.isArray(data?.vehicles) ? data.vehicles : []
  },
  staleTime: 60_000,
  gcTime: 15 * 60_000,
  retry: 1,
})

export function useVehiclePickerCars(filters: ReturnType<typeof createVehicleFilters>, open: boolean) {
  const { orgId, getToken } = useAuth()
  return useQuery({ ...pickerCars(withoutSearch(filters), { orgId, getToken }), enabled: open, placeholderData: keepPreviousData })
}

/** Loads the cars while the form around the picker is open, so they are there when it's opened. */
export function usePrepareVehiclePicker(active: boolean) {
  const { orgId, getToken } = useAuth()
  const queryClient = useQueryClient()
  React.useEffect(() => {
    if (active) void queryClient.prefetchQuery(pickerCars(withoutSearch(createVehicleFilters()), { orgId, getToken }))
  }, [active, orgId, getToken, queryClient])
}
