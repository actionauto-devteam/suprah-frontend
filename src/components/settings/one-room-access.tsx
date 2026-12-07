"use client"

import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { apiClient } from "@/lib/api-client"
import { ONE_ROOM_FEATURES, useOneRoomAccess, type OneRoomFeature } from "@/lib/one-room"
import { userErrorMessage } from "@/lib/user-error"
import { useAuth } from "@/providers/AuthProvider"
import type { OrganizationMember } from "@/types/organization"

/**
 * One Room access for one person, feature by feature (2026-12-04). Since
 * 2026-12-08 every staff member has every feature unless it's removed here.
 * The server checks this again. Hidden while One Room is only for testers,
 * except from the testers themselves.
 */
export function OneRoomAccess({ member }: { member: OrganizationMember }) {
    const { getToken } = useAuth()
    const queryClient = useQueryClient()
    const { data: me } = useOneRoomAccess()

    const save = useMutation({
        mutationFn: async ({ feature, access }: { feature: OneRoomFeature; access: string }) => {
            const token = await getToken()
            return apiClient.patch(
                `/api/organizations/${member.organizationId}/members/${member.userId}/one-room-access`,
                { feature, access },
                { headers: { Authorization: `Bearer ${token}` } },
            )
        },
        onSuccess: () => toast.success(`One Room access saved for ${member.fullName}`),
        onError: (error) => toast.error(userErrorMessage(error, "save One Room access")),
        onSettled: () => queryClient.invalidateQueries({ queryKey: ["org-members"] }),
    })

    if (!me?.open && !me?.features.length) return null

    return (
        <fieldset className="space-y-1.5" disabled={save.isPending}>
            <legend className="mb-1 text-xs font-medium text-muted-foreground">One Room{!me.open && " (only testers can enter for now)"}</legend>
            {ONE_ROOM_FEATURES.map(({ key, name }) => {
                return (
                    <Select
                        key={key}
                        value={member.oneRoomAccess?.[key] === false ? "removed" : "allowed"}
                        onValueChange={(access) => save.mutate({ feature: key, access })}
                        disabled={save.isPending}
                    >
                        <SelectTrigger className="h-8 w-72 max-w-full" aria-label={`One Room ${name} access for ${member.fullName}`}>
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="allowed">{name}: Allowed</SelectItem>
                            <SelectItem value="removed">{name}: Removed</SelectItem>
                        </SelectContent>
                    </Select>
                )
            })}
        </fieldset>
    )
}
