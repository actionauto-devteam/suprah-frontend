"use client"

import * as React from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Search, MapPin, MapPinOff, Navigation, Phone, Clock, ExternalLink, Crosshair, RefreshCw, List, Map as MapIcon, X } from "lucide-react"
import mapboxgl from "mapbox-gl"
import { geolocation } from "@/lib/geolocation";
import { validCoordinates } from "@/lib/driver-tracking-view"

import { useAuth } from "@/providers/AuthProvider"
import { useOrg } from "@/hooks/useOrg"
import { apiClient } from "@/lib/api-client"
import { useTheme } from "@/context/ThemeContext"

import { MembershipCardInline } from "@/components/customer/MembershipCardInline"
import { MembershipCardModal } from "@/components/customer/MembershipCardModal"
import { PerkNotHonoredForm } from "@/components/customer/PerkNotHonoredForm"
import { useMyMembership } from "@/hooks/api/useMembership"
import { activePerks, configuredOffer } from "@/lib/customer-launch"
import Link from "next/link"

// ---------------------------------------------------------------------------
// Static fallback: all 79 Utah Jiffy Lube locations from the store list XLS.
// Used if the API has not been seeded yet. Once seeded, the API response takes
// priority and these are ignored.
// ---------------------------------------------------------------------------
const STATIC_UTAH_LOCATIONS = [
  { _id: 's0', name: 'American Fork', address: '562 E. State Rd', city: 'American Fork', state: 'UT', zipCode: '84003', phone: '801-756-5333' },
  { _id: 's1', name: 'Ballard', address: '1516 East Highway 40', city: 'Ballard', state: 'UT', zipCode: '84066', phone: '435-725-5823' },
  { _id: 's2', name: 'Bountiful', address: '327 W. 500 S.', city: 'Bountiful', state: 'UT', zipCode: '84010', phone: '801-292-5061' },
  { _id: 's3', name: 'Brigham City', address: '692 S. Main St', city: 'Brigham City', state: 'UT', zipCode: '84302', phone: '435-723-3777' },
  { _id: 's4', name: 'Cedar City', address: '707 S. Main St', city: 'Cedar City', state: 'UT', zipCode: '84720', phone: '435-865-1111' },
  { _id: 's5', name: 'Cedar City', address: '1240 S. Sage Drive', city: 'Cedar City', state: 'UT', zipCode: '84720', phone: '435-867-9439' },
  { _id: 's6', name: 'Centerville', address: '300 West Parrish Lane', city: 'Centerville', state: 'UT', zipCode: '84014', phone: '801-298-3277' },
  { _id: 's7', name: 'Clinton', address: '1953 N. 2000 W.', city: 'Clinton', state: 'UT', zipCode: '84015', phone: '801-784-7952' },
  { _id: 's8', name: 'Draper', address: '1028 E. Draper Pkwy', city: 'Draper', state: 'UT', zipCode: '84020', phone: '801-576-1961' },
  { _id: 's9', name: 'Draper', address: '13955 South Bangerter Pkwy', city: 'Draper', state: 'UT', zipCode: '84020', phone: '801-553-7051' },
  { _id: 's10', name: 'Eagle Mountain', address: '4019 E. Pony Express Pkwy', city: 'Eagle Mountain', state: 'UT', zipCode: '84005', phone: '801-789-4166' },
  { _id: 's11', name: 'Farr West', address: '1783 W. 2700 N.', city: 'Farr West', state: 'UT', zipCode: '84404', phone: '801-737-3103' },
  { _id: 's12', name: 'Harrisville', address: '609 N. Harrisville Rd', city: 'Harrisville', state: 'UT', zipCode: '84404', phone: '801-394-3000' },
  { _id: 's13', name: 'Heber', address: '510 N. Main Street', city: 'Heber', state: 'UT', zipCode: '84032', phone: '435-654-2780' },
  { _id: 's14', name: 'Herriman', address: '13154 S. 5600 W.', city: 'Herriman', state: 'UT', zipCode: '84096', phone: '801-254-8768' },
  { _id: 's15', name: 'Herriman', address: '5146 W. Denali Park Dr.', city: 'Herriman', state: 'UT', zipCode: '84096', phone: '(801) 727-0200' },
  { _id: 's16', name: 'Highland', address: '5248 W. 11000 N.', city: 'Highland', state: 'UT', zipCode: '84003', phone: '801-772-0808' },
  { _id: 's17', name: 'Holladay', address: '2350 E. 4500 S.', city: 'Holladay', state: 'UT', zipCode: '84117', phone: '801-278-4760' },
  { _id: 's18', name: 'Holladay', address: '1804 Murray Holladay Rd', city: 'Holladay', state: 'UT', zipCode: '84117', phone: '801-272-1962' },
  { _id: 's19', name: 'Hurricane', address: '987 W State St', city: 'Hurricane', state: 'UT', zipCode: '84737', phone: '435-635-5002' },
  { _id: 's20', name: 'Kaysville', address: '215 W. 200 N.', city: 'Kaysville', state: 'UT', zipCode: '84037', phone: '801-593-0117' },
  { _id: 's21', name: 'Layton', address: '236 N. Fairfield Rd', city: 'Layton', state: 'UT', zipCode: '84041', phone: '801-544-5041' },
  { _id: 's22', name: 'Layton', address: '1370 N. Main St', city: 'Layton', state: 'UT', zipCode: '84041', phone: '801-546-6760' },
  { _id: 's23', name: 'Lehi', address: '116 S. 850 E.', city: 'Lehi', state: 'UT', zipCode: '84043', phone: '801-766-1914' },
  { _id: 's24', name: 'Lindon', address: '625 N. State St', city: 'Lindon', state: 'UT', zipCode: '84042', phone: '801-785-8097' },
  { _id: 's25', name: 'Logan', address: '1152 S. Main St', city: 'Logan', state: 'UT', zipCode: '84321', phone: '435-753-3999' },
  { _id: 's26', name: 'Logan', address: '30 E. 1400 N.', city: 'Logan', state: 'UT', zipCode: '84341', phone: '435-753-8276' },
  { _id: 's27', name: 'Magna', address: '7200 W. 3444 S.', city: 'Magna', state: 'UT', zipCode: '84044', phone: '801-508-7721' },
  { _id: 's28', name: 'Midvale', address: '1331 Fort Union Blvd', city: 'Midvale', state: 'UT', zipCode: '84121', phone: '801-943-4752' },
  { _id: 's29', name: 'Midvale', address: '7087 Bingham Junction Blvd.', city: 'Midvale', state: 'UT', zipCode: '84047', phone: '801-260-5057' },
  { _id: 's30', name: 'Murray', address: '4949 S. State St', city: 'Murray', state: 'UT', zipCode: '84107', phone: '801-263-9066' },
  { _id: 's31', name: 'Murray', address: '5601 S. 900 E.', city: 'Murray', state: 'UT', zipCode: '84121', phone: '801-261-4808' },
  { _id: 's32', name: 'Murray', address: '6390 S. Highland Dr', city: 'Murray', state: 'UT', zipCode: '84121', phone: '801-278-7421' },
  { _id: 's33', name: 'North Ogden', address: '2381 N. 400 E.', city: 'North Ogden', state: 'UT', zipCode: '84414', phone: '801-737-3112' },
  { _id: 's34', name: 'North Salt Lake', address: '989 N. Hwy 89', city: 'North Salt Lake', state: 'UT', zipCode: '84054', phone: '801-296-1921' },
  { _id: 's35', name: 'Ogden', address: '192 36th St', city: 'Ogden', state: 'UT', zipCode: '84405', phone: '801-392-2665' },
  { _id: 's36', name: 'Ogden', address: '442 12th Street', city: 'Ogden', state: 'UT', zipCode: '84404', phone: '801-689-2870' },
  { _id: 's37', name: 'Orem', address: '809 N. State St', city: 'Orem', state: 'UT', zipCode: '84057', phone: '801-764-9500' },
  { _id: 's38', name: 'Orem', address: '91 N. State St', city: 'Orem', state: 'UT', zipCode: '84057', phone: '801-226-1150' },
  { _id: 's39', name: 'Orem', address: '991 S. State', city: 'Orem', state: 'UT', zipCode: '84097', phone: '801-225-0703' },
  { _id: 's40', name: 'Payson', address: '1094 W 800 S', city: 'Payson', state: 'UT', zipCode: '84651', phone: '801-658-5539' },
  { _id: 's41', name: 'Provo', address: '290 W. 1230 N.', city: 'Provo', state: 'UT', zipCode: '84604', phone: '801-377-7636' },
  { _id: 's42', name: 'Provo', address: '1575 N. Freedom Blvd', city: 'Provo', state: 'UT', zipCode: '84604', phone: '801-377-2072' },
  { _id: 's43', name: 'Provo', address: '836 S. University Ave', city: 'Provo', state: 'UT', zipCode: '84601', phone: '801-370-0303' },
  { _id: 's44', name: 'Provo', address: '3711 North 40 East', city: 'Provo', state: 'UT', zipCode: '84604', phone: '801-224-2854' },
  { _id: 's45', name: 'Riverdale', address: '913 W. Riverdale Rd.', city: 'Riverdale', state: 'UT', zipCode: '84405', phone: '801-690-7682' },
  { _id: 's46', name: 'Riverton', address: '1625 W. 12600 S.', city: 'Riverton', state: 'UT', zipCode: '84065', phone: '801-446-1315' },
  { _id: 's47', name: 'Riverton', address: '13318 S. Market Center Dr', city: 'Riverton', state: 'UT', zipCode: '84065', phone: '801-676-7528' },
  { _id: 's48', name: 'Roy', address: '4080 Midland Drive', city: 'Roy', state: 'UT', zipCode: '84067', phone: '801-731-8778' },
  { _id: 's49', name: 'Salt Lake City', address: '3300 S. Main St.', city: 'Salt Lake City', state: 'UT', zipCode: '84115', phone: '801-487-9561' },
  { _id: 's50', name: 'Salt Lake City', address: '804 E. 400 S.', city: 'Salt Lake City', state: 'UT', zipCode: '84102', phone: '801-363-6604' },
  { _id: 's51', name: 'Salt Lake City', address: '757 W. North Temple', city: 'Salt Lake City', state: 'UT', zipCode: '84116', phone: '801-355-1385' },
  { _id: 's52', name: 'Salt Lake City', address: '2102 S. Main St', city: 'Salt Lake City', state: 'UT', zipCode: '84115', phone: '801-467-1861' },
  { _id: 's53', name: 'Salt Lake City', address: '677 E 400 S', city: 'Salt Lake City', state: 'UT', zipCode: '84102', phone: '801-355-7803' },
  { _id: 's54', name: 'Salt Lake City', address: '1577 Foothill Dr', city: 'Salt Lake City', state: 'UT', zipCode: '84108', phone: '801-583-0290' },
  { _id: 's55', name: 'Salt Lake City', address: '2000 E. 3302 S.', city: 'Salt Lake City', state: 'UT', zipCode: '84109', phone: '801-486-0412' },
  { _id: 's56', name: 'Sandy', address: '9045 S. 255 W.', city: 'Sandy', state: 'UT', zipCode: '84070', phone: '801-562-2035' },
  { _id: 's57', name: 'Sandy', address: '10620 S. 700 E.', city: 'Sandy', state: 'UT', zipCode: '84070', phone: '801-576-9445' },
  { _id: 's58', name: 'Sandy', address: '9400 South 2047 East', city: 'Sandy', state: 'UT', zipCode: '84093', phone: '801-845-4722' },
  { _id: 's59', name: 'Saratoga Springs', address: '284 E Crossroads Blvd', city: 'Saratoga Springs', state: 'UT', zipCode: '84043', phone: '801-766-3300' },
  { _id: 's60', name: 'South Jordan', address: '3332 W. South Jordan Pkwy', city: 'South Jordan', state: 'UT', zipCode: '84095', phone: '(801) 662-0679' },
  { _id: 's61', name: 'South Jordan', address: '11333 S. Redwood Rd.', city: 'South Jordan', state: 'UT', zipCode: '84095', phone: '(801) 727-7370' },
  { _id: 's62', name: 'South Ogden', address: '5746 Harrison Blvd', city: 'South Ogden', state: 'UT', zipCode: '84403', phone: '801-475-4355' },
  { _id: 's63', name: 'Spanish Fork', address: '901 Expressway Lane', city: 'Spanish Fork', state: 'UT', zipCode: '84660', phone: '801-798-3993' },
  { _id: 's64', name: 'Springville', address: '1703 W. 400 S.', city: 'Springville', state: 'UT', zipCode: '84663', phone: '801-491-6868' },
  { _id: 's65', name: 'St. George', address: '1287 W. Sunset Blvd', city: 'St. George', state: 'UT', zipCode: '84770', phone: '435-688-2158' },
  { _id: 's66', name: 'St. George', address: '1393 S River Road', city: 'St. George', state: 'UT', zipCode: '84790', phone: '(435) 703-9576' },
  { _id: 's67', name: 'Sugarhouse', address: '2097 S. 1200 E.', city: 'Sugarhouse', state: 'UT', zipCode: '84105', phone: '801-466-9789' },
  { _id: 's68', name: 'Syracuse', address: '1129 W. 1700 S.', city: 'Syracuse', state: 'UT', zipCode: '84075', phone: '801-825-9300' },
  { _id: 's69', name: 'Taylorsville', address: '2196 W. 5400 S.', city: 'Taylorsville', state: 'UT', zipCode: '84129', phone: '801-964-6800' },
  { _id: 's70', name: 'Tooele', address: '21 W. 1280 N.', city: 'Tooele', state: 'UT', zipCode: '84074', phone: '435-882-2218' },
  { _id: 's71', name: 'Vineyard', address: '199 N Geneva Rd', city: 'Vineyard', state: 'UT', zipCode: '84059', phone: '385-537-0500' },
  { _id: 's72', name: 'Washington', address: '1064 W. Red Cliffs Dr', city: 'Washington', state: 'UT', zipCode: '84780', phone: '435-656-1200' },
  { _id: 's73', name: 'West Jordan', address: '6131 S. 4800 W.', city: 'West Jordan', state: 'UT', zipCode: '84118', phone: '801-957-1057' },
  { _id: 's74', name: 'West Jordan', address: '1735 W. 9000 S.', city: 'West Jordan', state: 'UT', zipCode: '84088', phone: '801-566-4075' },
  { _id: 's75', name: 'West Jordan', address: '7867 S. Airport Rd', city: 'West Jordan', state: 'UT', zipCode: '84088', phone: '801-280-5505' },
  { _id: 's76', name: 'West Jordan', address: '7805 Redwood Rd', city: 'West Jordan', state: 'UT', zipCode: '84088', phone: '801-562-0442' },
  { _id: 's77', name: 'West Valley', address: '3796 W. 3500 S.', city: 'West Valley', state: 'UT', zipCode: '84120', phone: '801-969-6457' },
  { _id: 's78', name: 'West Valley', address: '1850 W. 4100 S.', city: 'West Valley', state: 'UT', zipCode: '84119', phone: '801-972-3455' },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function getDistanceFromLatLonInMiles(lat1: number, lon1: number, lat2: number, lon2: number) {
  const R = 3958.8;
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * A location's map pin as [lng, lat], or null when it can't be shown: missing,
 * not two numbers, or outside the US. That includes 0,0, which the April
 * import saved when it found no match and which put the pin off the coast of
 * Africa (2026-11-18). The partner network is in the US (Alaska and Hawaii
 * included).
 */
function usablePin(loc: { location?: { coordinates?: unknown } } | null | undefined): [number, number] | null {
  const coordinates = loc?.location?.coordinates
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null
  const [lng, lat] = coordinates
  if (!validCoordinates({ lat, lng })) return null
  if (lat < 18 || lat > 72 || lng > -65) return null
  return [lng, lat]
}

/** A location's name, with its city when the name doesn't already say it. */
function locationTitle(loc: { name?: string; city?: string }): string {
  const name = String(loc.name ?? '').trim()
  const city = String(loc.city ?? '').trim()
  if (!name) return city
  return city && !name.toLowerCase().includes(city.toLowerCase()) ? `${name} – ${city}` : name
}

/** The map label: the title without the "Jiffy Lube - " every location shares. */
function markerLabel(loc: { name?: string; city?: string }): string {
  const title = locationTitle(loc)
  return title.replace(/^jiffy lube\s*[-–]\s*/i, '') || title
}

const MAP_UNAVAILABLE = "The map isn't available right now. Use the list and Open in Google Maps for directions."
const MAP_TROUBLE = "Part of the map didn't load. Check your connection, or use the list and Open in Google Maps for directions."

/** Google Maps for a location's address, opened in a new tab. */
function googleMapsUrl(loc: { address?: string; city?: string; state?: string; zipCode?: string }): string {
  return `https://maps.google.com/?q=${encodeURIComponent(`${loc.address}, ${loc.city}, ${loc.state} ${loc.zipCode}`)}`
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
export default function ServiceNetworkPage() {
  const { getToken } = useAuth()
  const { organization } = useOrg()
  const { theme } = useTheme()
  const { data: membership } = useMyMembership()
  const launchOffer = configuredOffer(membership?.launch?.counterOfferText, membership?.launch?.counterOfferTerms)
  const launchPerks = activePerks(membership?.launch?.perks)
  const [locations, setLocations] = React.useState<any[]>([])
  const [sortedLocations, setSortedLocations] = React.useState<any[]>([])
  const [searchQuery, setSearchQuery] = React.useState("")
  const [userCoords, setUserCoords] = React.useState<{ lat: number; lng: number } | null>(null)
  const [isLoading, setIsLoading] = React.useState(true)
  const [mapNotice, setMapNotice] = React.useState<string | null>(null)
  const [isLocating, setIsLocating] = React.useState(false)
  const [selectedLocationId, setSelectedLocationId] = React.useState<string | null>(null)
  // The card the customer tapped that has no pin: its note explains why (2026-11-23).
  const [noPinNoteId, setNoPinNoteId] = React.useState<string | null>(null)
  const [mobileTab, setMobileTab] = React.useState<'list' | 'map'>('list')
  const [cardOpen, setCardOpen] = React.useState(false)

  const mapRef = React.useRef<HTMLDivElement | null>(null)
  const mapInstanceRef = React.useRef<mapboxgl.Map | null>(null)
  const mapThemeRef = React.useRef<"light" | "dark" | null>(null)
  const markersRef = React.useRef<mapboxgl.Marker[]>([])
  const userMarkerRef = React.useRef<mapboxgl.Marker | null>(null)

  const mapboxToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN

  // -------------------------------------------------------------------------
  // 1. Fetch from API; fall back to static list if empty / error
  // -------------------------------------------------------------------------
  const fetchLocations = React.useCallback(async () => {
    setIsLoading(true)
    try {
      const token = await getToken()
      const res = await apiClient.get('/api/service/locations', {
        headers: { Authorization: `Bearer ${token}` }
      })
      const apiData: any[] = res.data?.data || []

      if (apiData.length > 0) {
        setLocations(apiData)
      } else {
        // DB not seeded yet: use the static list (no pins, so the list and
        // Google Maps still work while the map stays empty).
        setLocations(STATIC_UTAH_LOCATIONS)
      }
    } catch {
      setLocations(STATIC_UTAH_LOCATIONS)
    } finally {
      setIsLoading(false)
    }
  }, [getToken])

  React.useEffect(() => { fetchLocations() }, [fetchLocations])

  // 2. Pins come only from the saved locations (2026-11-23). The page used to
  // look up missing ones from the browser with the US Census service, but that
  // service doesn't let web pages read its answers, so every lookup failed.
  // The pin script (scripts/fix-service-location-pins.ts) fixes saved pins.

  // -------------------------------------------------------------------------
  // 3. Map init
  // -------------------------------------------------------------------------
  React.useEffect(() => {
    const token = mapboxToken?.trim()
    if (!token || !mapRef.current || mapInstanceRef.current) return
    if (!token.startsWith('pk.')) { setMapNotice(MAP_UNAVAILABLE); return }

    mapboxgl.accessToken = token
    mapThemeRef.current = theme
    const map = new mapboxgl.Map({
      container: mapRef.current,
      style: theme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/streets-v12",
      center: [-111.891, 40.761],
      zoom: 8,
      attributionControl: false,
    })
    map.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right')
    map.on('load', () => map.resize())
    map.on('error', () => setMapNotice(MAP_TROUBLE))

    const ro = new ResizeObserver(() => mapInstanceRef.current?.resize())
    ro.observe(mapRef.current)
    mapInstanceRef.current = map

    return () => { ro.disconnect(); map.remove(); mapInstanceRef.current = null }
  }, [mapboxToken])

  React.useEffect(() => {
    const map = mapInstanceRef.current
    if (!map || mapThemeRef.current === theme) return
    mapThemeRef.current = theme
    map.setStyle(theme === "dark" ? "mapbox://styles/mapbox/dark-v11" : "mapbox://styles/mapbox/streets-v12")
  }, [theme])

  // -------------------------------------------------------------------------
  // 4. Filter + sort
  // -------------------------------------------------------------------------
  React.useEffect(() => {
    const q = searchQuery.toLowerCase()
    const filtered = locations.filter(loc =>
      loc.name.toLowerCase().includes(q) ||
      loc.city.toLowerCase().includes(q) ||
      loc.zipCode?.includes(q) ||
      loc.address.toLowerCase().includes(q)
    )

    const parsed = filtered.map(loc => {
      // Only a usable pin gives a distance (2026-11-18).
      const pin = usablePin(loc)
      let distNum = Infinity
      if (userCoords && pin) {
        distNum = getDistanceFromLatLonInMiles(userCoords.lat, userCoords.lng, pin[1], pin[0])
      }
      return {
        ...loc,
        pin,
        distanceNum: distNum,
        distance: distNum === Infinity ? "" : `${distNum.toFixed(1)} mi`,
        time: distNum === Infinity ? "" : `${Math.round((distNum / 35) * 60)} min`,
      }
    })

    parsed.sort((a, b) =>
      userCoords ? a.distanceNum - b.distanceNum : a.city.localeCompare(b.city)
    )

    // "Closest" only for a location with a known distance.
    setSortedLocations(parsed.map((loc, index) => ({
      ...loc,
      isClosest: Boolean(userCoords) && index === 0 && Number.isFinite(loc.distanceNum),
    })))
  }, [locations, searchQuery, userCoords])

  // -------------------------------------------------------------------------
  // 5. Map markers
  // -------------------------------------------------------------------------
  React.useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    markersRef.current.forEach(m => m.remove())
    markersRef.current = []

    sortedLocations.forEach((loc) => {
      // Only usable pins go on the map (2026-11-18).
      const pin: [number, number] | null = loc.pin ?? usablePin(loc)
      if (!pin) return
      const [lng, lat] = pin
      const isClosest = Boolean(loc.isClosest)
      const pinColor = isClosest ? "#16a34a" : "#3b82f6"

      // Built from text, not HTML, so a name or address can never add markup.
      const popupBody = document.createElement('div')
      popupBody.style.cssText = 'color:#18181b;padding:4px;max-width:240px;overflow-wrap:anywhere;'
      const addLine = (text: string, style: string) => {
        const line = document.createElement('div')
        line.style.cssText = style
        line.textContent = text
        popupBody.appendChild(line)
      }
      addLine(locationTitle(loc), 'font-weight:600;font-size:14px;margin-bottom:2px;')
      addLine(`${loc.address}, ${loc.city}, ${loc.state} ${loc.zipCode}`, 'font-size:12px;color:#52525b;')
      if (loc.phone) addLine(loc.phone, 'font-size:12px;color:#52525b;margin-top:2px;')
      if (loc.distance) addLine(`${loc.distance} away`, 'font-size:12px;font-weight:600;color:#15803d;margin-top:4px;')
      const popup = new mapboxgl.Popup({ offset: 36, closeButton: false }).setDOMContent(popupBody)

      // Custom element: persistent label above + pin below
      const el = document.createElement('div')
      el.className = 'sn-marker-wrap'
      const label = document.createElement('div')
      label.className = isClosest ? 'sn-marker-label sn-marker-label--closest' : 'sn-marker-label'
      label.textContent = markerLabel(loc)
      const dot = document.createElement('div')
      dot.className = 'sn-marker-pin'
      dot.style.background = pinColor
      const stem = document.createElement('div')
      stem.className = 'sn-marker-stem'
      stem.style.background = pinColor
      el.append(label, dot, stem)

      const marker = new mapboxgl.Marker({ element: el, anchor: 'bottom' })
        .setLngLat([lng, lat])
        .setPopup(popup)
        .addTo(map)

      markersRef.current.push(marker)
    })
  }, [sortedLocations])

  // -------------------------------------------------------------------------
  // 6. Handlers
  // -------------------------------------------------------------------------
  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setMapNotice("Geolocation is not supported on this browser.")
      return
    }
    if (typeof window !== "undefined" && window.isSecureContext === false) {
      setMapNotice("Location requires a secure (HTTPS) connection.")
      return
    }

    setIsLocating(true)
    setMapNotice("Locating…")

    geolocation.getCurrentPosition(
      pos => {
        setIsLocating(false)
        const { latitude, longitude } = pos.coords
        if (typeof latitude !== "number" || typeof longitude !== "number") {
          setMapNotice("We couldn't find your location. Wait a moment, then try again.")
          return
        }

        const coords = { lat: latitude, lng: longitude }
        setUserCoords(coords)
        setMapNotice(null)

        if (mapInstanceRef.current) {
          mapInstanceRef.current.flyTo({ center: [coords.lng, coords.lat], zoom: 12, duration: 2000 })

          if (userMarkerRef.current) userMarkerRef.current.remove()
          const el = document.createElement('div')
          el.className = 'w-4 h-4 rounded-full bg-blue-500 border-[3px] border-white shadow-[0_0_10px_rgba(59,130,246,0.8)]'
          userMarkerRef.current = new mapboxgl.Marker({ element: el })
            .setLngLat([coords.lng, coords.lat])
            .addTo(mapInstanceRef.current)
        }
      },
      err => {
        setIsLocating(false)
        const message = err.code === err.PERMISSION_DENIED
          ? "Location access denied. Enable location permission for this site in your browser settings."
          : err.code === err.POSITION_UNAVAILABLE
            ? "Your location is currently unavailable. Check your device's GPS/location settings and try again."
            : err.code === err.TIMEOUT
              ? "Locating timed out. Check your connection and try again."
              : "We couldn't find your location. Wait a moment, then try again."
        setMapNotice(message)
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 }
    )
  }

  const flyToLocation = (loc: any) => {
    setSelectedLocationId(loc._id)
    const pin: [number, number] | null = loc.pin ?? usablePin(loc)
    if (!pin) {
      // Nothing to show on the map: stay on the list and explain on the card
      // itself, where the customer is looking (2026-11-23).
      setNoPinNoteId(loc._id)
      return
    }
    setNoPinNoteId(null)
    setMobileTab('map')
    mapInstanceRef.current?.flyTo({ center: pin, zoom: 14, duration: 1500 })
  }

  // Resize map when mobile tab switches to map (Mapbox needs explicit resize after display:none → block)
  React.useEffect(() => {
    if (mobileTab === 'map') {
      requestAnimationFrame(() => {
        mapInstanceRef.current?.resize()
        // second pass in case the first fires before layout is painted
        setTimeout(() => mapInstanceRef.current?.resize(), 100)
      })
    }
  }, [mobileTab])

  // -------------------------------------------------------------------------
  // 7. Render
  // -------------------------------------------------------------------------
  return (
    <div className="flex flex-col pb-4 animate-in fade-in slide-in-from-bottom-4 duration-700 lg:h-[calc(100vh-8rem)] lg:pb-0">

      {/* Header */}
      <div className="shrink-0 mb-4">
        <div className="flex flex-col gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">Service Network</h1>
            <p className="text-muted-foreground mt-1 text-sm sm:text-base max-w-2xl hidden sm:block">
              Find a participating {organization?.name || "Your Dealership"} partner location near you. Show your membership card at the counter. Call the location to book.
            </p>
          </div>
          <div className="flex gap-2 w-full">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Zip, City, or Address…"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-9 h-10 bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800"
              />
            </div>
            <Button onClick={handleLocateMe} disabled={isLocating} variant="outline" className="shrink-0 h-10 bg-white dark:bg-zinc-900 px-3">
              <Crosshair className={`w-4 h-4 sm:mr-2 ${isLocating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{isLocating ? 'Locating…' : 'Locate Me'}</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Notices (your location, the map): above both the list and the map, so
          phones see them on either tab (2026-11-18). */}
      {mapNotice && (
        <div role="status" aria-live="polite" className="mb-3 shrink-0 flex items-start gap-2 rounded-lg border border-border bg-zinc-100 px-3 py-2 text-sm text-foreground dark:bg-zinc-800">
          <Crosshair className={`mt-0.5 h-4 w-4 shrink-0 text-muted-foreground ${isLocating ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="min-w-0 flex-1 break-words">{mapNotice}</span>
          {!isLocating && (
            <button
              type="button"
              onClick={() => setMapNotice(null)}
              className="-m-1 shrink-0 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Dismiss notice"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Mobile tab switcher — hidden on lg+ */}
      <div className="flex lg:hidden gap-1.5 p-1 bg-zinc-100 dark:bg-zinc-900 rounded-xl mb-4 shrink-0">
        <button
          onClick={() => setMobileTab('list')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-semibold rounded-lg transition-all touch-manipulation ${mobileTab === 'list'
            ? 'bg-white dark:bg-zinc-800 shadow text-foreground'
            : 'text-muted-foreground hover:text-foreground'
            }`}
        >
          <List className="w-4 h-4" />
          Locations
          <span className="text-xs text-muted-foreground font-normal">({sortedLocations.length})</span>
        </button>
        <button
          onClick={() => setMobileTab('map')}
          className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-sm font-semibold rounded-lg transition-all touch-manipulation ${mobileTab === 'map'
            ? 'bg-white dark:bg-zinc-800 shadow text-foreground'
            : 'text-muted-foreground hover:text-foreground'
            }`}
        >
          <MapIcon className="w-4 h-4" />
          Map
        </button>
      </div>

      {/* Map & List Layout */}
      <div className="flex flex-col lg:flex-row lg:gap-6 lg:flex-1 lg:min-h-0">

        {/* Left: Location list */}
        <div className={`${mobileTab === 'list' ? 'block' : 'hidden'} lg:block w-full lg:w-100 lg:flex-col lg:gap-4 lg:overflow-y-auto lg:pr-2 lg:pb-8 custom-scrollbar`}>
          {/* Membership card — always visible above the location list, synced with the full card on the Membership page */}
          <MembershipCardInline onClick={() => setCardOpen(true)} />
          {membership?.launch && (
            <div className="mb-4 space-y-3">
              <Button asChild className="h-11 w-full rounded-xl">
                <Link href="/customer/network/counter">Show at the counter</Link>
              </Button>
              {launchOffer ? (
                <div className="rounded-xl border border-border bg-card p-3">
                  <p className="text-sm font-semibold">Configured offer</p>
                  {launchOffer.text && <p className="mt-1 text-sm">{launchOffer.text}</p>}
                  {launchOffer.terms && <p className="mt-1 text-xs text-muted-foreground">{launchOffer.terms}</p>}
                </div>
              ) : (
                <p className="text-xs leading-5 text-muted-foreground">
                  Participating locations can verify your membership. No discount is listed until your dealership saves counter terms.
                </p>
              )}
              <PerkNotHonoredForm perks={launchPerks} />
            </div>
          )}

          <div className="flex justify-between items-end mb-3 lg:mt-2 lg:mb-1 shrink-0">
            <h3 className="text-sm font-bold uppercase tracking-widest text-muted-foreground">
              {userCoords ? 'Nearest Locations' : 'All Locations'} · Jiffy Lube
            </h3>
            <span className="text-xs font-medium text-muted-foreground bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full">
              {sortedLocations.length} results
            </span>
          </div>

          <div className="flex flex-col gap-3 pb-24 lg:pb-4 shrink-0">
            {isLoading ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center gap-2 border border-dashed rounded-lg">
                <RefreshCw className="w-5 h-5 animate-spin" />
                <p className="text-sm">Loading locations…</p>
              </div>
            ) : sortedLocations.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground border border-dashed rounded-lg">
                <p className="text-sm">No partner locations found matching your search.</p>
              </div>
            ) : sortedLocations.slice(0, 30).map((loc) => (
              <Card
                key={loc._id}
                onClick={() => flyToLocation(loc)}
                className={`p-4 transition-all cursor-pointer touch-manipulation ${loc.isClosest
                  ? 'bg-primary/5 dark:bg-primary/10 border-primary/30 relative overflow-hidden'
                  : selectedLocationId === loc._id
                    ? 'bg-primary/5 border-primary/30 dark:bg-primary/10 dark:border-primary/30'
                    : 'bg-white dark:bg-zinc-950 hover:bg-zinc-50 dark:hover:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                  }`}
              >
                {loc.isClosest && (
                  <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-[11px] px-1.5 py-0.5 font-bold uppercase tracking-wider rounded-bl-lg">
                    Closest
                  </div>
                )}

                <div className="flex justify-between items-start mb-1 pr-12">
                  <h4 className={`font-semibold text-sm ${loc.isClosest ? 'text-primary' : 'text-foreground'}`}>
                    {loc.name}
                  </h4>
                  {loc.distance && (
                    <span className="text-xs font-medium bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full text-zinc-600 dark:text-zinc-300 shrink-0">
                      {loc.distance}
                    </span>
                  )}
                </div>

                <p className="text-sm text-muted-foreground flex items-start gap-1.5 mb-1 leading-tight">
                  <MapPin className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  {loc.address}, {loc.city}, {loc.state} {loc.zipCode}
                </p>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  {/* Our built-in map (the Map tab on phones, beside the list on
                      wider screens), never Google Maps (2026-11-23). */}
                  {loc.pin ? (
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); flyToLocation(loc) }}
                      className="-my-1 flex items-center gap-1 rounded py-1 font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring touch-manipulation"
                    >
                      <MapIcon className="w-3 h-3" aria-hidden="true" />
                      <span className="lg:hidden">Show on Map tab</span>
                      <span className="hidden lg:inline">Show on the map</span>
                    </button>
                  ) : (
                    <span className="flex items-center gap-1">
                      <MapPinOff className="w-3 h-3" aria-hidden="true" />
                      <span className="lg:hidden">Not shown on the Map tab</span>
                      <span className="hidden lg:inline">Not shown on the map</span>
                    </span>
                  )}
                  {loc.time && (
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" /> ~{loc.time} drive
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    {loc.phone || 'Not provided'}
                  </span>
                </div>

                {noPinNoteId === loc._id && !loc.pin && (
                  <p role="status" className="mt-2 rounded-md bg-zinc-100 dark:bg-zinc-800 px-2.5 py-1.5 text-xs text-foreground break-words">
                    <span className="lg:hidden">This location isn&apos;t on the Map tab yet.</span>
                    <span className="hidden lg:inline">This location isn&apos;t on the map yet.</span>
                    {' '}Open in Google Maps gives directions in a new tab.
                  </p>
                )}

                <div className="mt-3 flex gap-2">
                  <Button
                    variant={loc.isClosest ? 'default' : 'outline'}
                    size="sm"
                    className="flex-1 h-9 text-xs touch-manipulation"
                    aria-label={`Open ${locationTitle(loc)} in Google Maps (opens in a new tab)`}
                    onClick={e => {
                      e.stopPropagation()
                      window.open(googleMapsUrl(loc), '_blank', 'noopener,noreferrer')
                    }}
                  >
                    Open in Google Maps <ExternalLink className="w-3 h-3 ml-1.5" aria-hidden="true" />
                  </Button>
                </div>
              </Card>
            ))}

            {sortedLocations.length > 30 && (
              <p className="text-xs text-center text-muted-foreground pt-2 font-medium">
                +{sortedLocations.length - 30} more — use search to filter.
              </p>
            )}
          </div>
        </div>

        {/* Right: Map */}
        <div className={`${mobileTab === 'map' ? 'block' : 'hidden'} lg:flex lg:flex-col lg:flex-1 w-full h-[68dvh] lg:h-auto`}>
          <Card className="flex-1 w-full h-full bg-zinc-100 dark:bg-zinc-900 border-border/50 shadow-inner overflow-hidden relative">
            {!mapboxgl.supported() ? (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center z-10">
                <p className="text-sm text-white bg-black/80 px-4 py-2 rounded-2xl">
                  The map can&apos;t show in this browser. Use the list and Open in Google Maps for directions.
                </p>
              </div>
            ) : mapboxToken ? (
              <div ref={mapRef} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
                <div className="bg-white/80 dark:bg-zinc-900/80 backdrop-blur-xl p-8 rounded-3xl shadow-xl border border-white/20 dark:border-zinc-800 max-w-sm">
                  <Navigation className="w-12 h-12 text-zinc-400 mx-auto mb-4" />
                  <h3 className="text-xl font-bold mb-2">Map unavailable</h3>
                  <p className="text-sm text-muted-foreground">{MAP_UNAVAILABLE}</p>
                </div>
              </div>
            )}

          </Card>
        </div>
      </div>

      <style jsx global>{`
        .custom-scrollbar::-webkit-scrollbar { width: 6px !important; height: 6px !important; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent !important; border-radius: 9999px !important; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #3f3f46 !important; border-radius: 9999px !important; border: 2px solid transparent !important; background-clip: padding-box !important; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #52525b !important; }
        html.dark .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #27272a !important; }
        html.dark .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #3f3f46 !important; }

        /* ── Service Network custom map markers ── */
        .sn-marker-wrap {
          display: flex;
          flex-direction: column;
          align-items: center;
          cursor: pointer;
        }
        .sn-marker-label {
          background: rgba(15, 15, 20, 0.82);
          color: #f4f4f5;
          font-size: 11px;
          font-weight: 600;
          line-height: 1.3;
          padding: 3px 7px;
          border-radius: 5px;
          /* Long names wrap instead of ending in "…" (2026-11-18). */
          white-space: normal;
          overflow-wrap: anywhere;
          width: max-content;
          max-width: 160px;
          margin-bottom: 3px;
          box-shadow: 0 1px 6px rgba(0,0,0,0.55);
          letter-spacing: 0.01em;
          pointer-events: none;
          text-align: center;
          border: 1px solid rgba(255,255,255,0.12);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
        }
        .sn-marker-label--closest {
          background: rgba(22, 163, 74, 0.92);
          color: #fff;
          border-color: rgba(255,255,255,0.3);
        }
        .sn-marker-pin {
          width: 14px;
          height: 14px;
          border-radius: 50%;
          border: 2.5px solid #ffffff;
          box-shadow: 0 2px 6px rgba(0,0,0,0.45);
          flex-shrink: 0;
        }
        .sn-marker-stem {
          width: 2px;
          height: 6px;
          border-radius: 1px;
          opacity: 0.7;
          flex-shrink: 0;
        }
        .sn-marker-wrap:hover .sn-marker-label {
          background: rgba(15, 15, 20, 0.95);
          box-shadow: 0 2px 10px rgba(0,0,0,0.65);
        }
        .sn-marker-wrap .mapboxgl-popup { pointer-events: auto; }
      `}</style>

      <MembershipCardModal isOpen={cardOpen} onOpenChange={setCardOpen} />
    </div>
  )
}
