export interface MapCenter {
    lat: number;
    lng: number;
    zoom: number;
}

export function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const BROAD_REGIONS: Record<string, MapCenter> = {
    "Asia": { lat: 25, lng: 95, zoom: 2 },
    "Europe": { lat: 50, lng: 15, zoom: 4 },
    "North America": { lat: 45, lng: -100, zoom: 3 },
    "South America": { lat: -21, lng: -60, zoom: 3 },
    "Africa": { lat: 2, lng: 17, zoom: 3 },
    "Oceania": { lat: -25, lng: 135, zoom: 4 },
    "Antarctica": { lat: -75, lng: 0, zoom: 2 },
    "Global": { lat: 20, lng: 0, zoom: 2 }
};

export const getDynamicRegionCenter = async (type: string, value: string, google: any): Promise<MapCenter> => {
    if (type === "global" || value === "global") return BROAD_REGIONS["Global"];
    if (BROAD_REGIONS[value]) return BROAD_REGIONS[value];
    if (type === "global") return BROAD_REGIONS["Global"];

    if (google && google.maps && google.maps.Geocoder) {
        const geocoder = new google.maps.Geocoder();
        try {
            const response = await geocoder.geocode({ address: value });
            if (response && response.results && response.results.length > 0) {
                const result = response.results[0];
                const location = result.geometry.location;
                const viewport = result.geometry.viewport;

                let zoom = 5;
                if (type === "province") zoom = 7;
                if (type === "city") zoom = 11;

                if (viewport) {
                    const ne = viewport.getNorthEast();
                    const sw = viewport.getSouthWest();
                    const latDiff = Math.abs(ne.lat() - sw.lat());
                    const lngDiff = Math.abs(ne.lng() - sw.lng());
                    const maxDiff = Math.max(latDiff, lngDiff);

                    if (maxDiff > 30) zoom = 3;
                    else if (maxDiff > 10) zoom = 4;
                    else if (maxDiff > 5) zoom = 5;
                    else if (maxDiff > 2) zoom = 7;
                    else if (maxDiff > 0.5) zoom = 9;
                    else zoom = 12;
                }

                return {
                    lat: location.lat(),
                    lng: location.lng(),
                    zoom: zoom
                };
            }
        } catch (error) {
            console.error("Geocoding failed for:", value, error);
        }
    }

    return BROAD_REGIONS["Global"];
};

export async function getLocationDetailsFromCoords(lat: number, lng: number): Promise<{ country: string | null; countryLong: string | null; state: string | null; city: string | null } | null> {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) return null;
    try {
        const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`;
        const res = await fetch(url);
        const data = await res.json();

        if (data.status === "OK" && data.results.length > 0) {
            let country = null;
            let countryLong = null;
            let state = null;
            let city = null;

            for (const result of data.results) {
                for (const component of result.address_components) {
                    if (!country && component.types.includes('country')) {
                        country = component.short_name;
                        countryLong = component.long_name;
                    }
                    if (!state && component.types.includes('administrative_area_level_1')) {
                        state = component.short_name;
                    }
                    if (!city && (component.types.includes('locality') || component.types.includes('administrative_area_level_2'))) {
                        city = component.long_name;
                    }
                }
                if (country && state && city) break;
            }

            if (country) {
                return { country, countryLong, state, city };
            }
        }
        return null;
    } catch {
        return null;
    }
}
