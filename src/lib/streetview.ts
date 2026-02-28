export async function checkStreetView(lat: number, lng: number, radius = 1000, source = 'outdoor'): Promise<{ ok: boolean; lat?: number; lng?: number }> {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
        console.error("Google Maps API Key missing in environment");
        return { ok: true };
    }

    try {
        let url = `https://maps.googleapis.com/maps/api/streetview/metadata?location=${lat},${lng}&key=${apiKey}&radius=${radius}`;
        if (source === 'outdoor') {
            url += `&source=outdoor`;
        }

        const res = await fetch(url);
        const data = await res.json();

        if (data.status === "OK") {
            return {
                ok: true,
                lat: data.location.lat,
                lng: data.location.lng
            };
        }

        // Fallback for sparse countries (China, North Korea, etc.) where official Google 'outdoor' coverage is forbidden
        if (source === 'outdoor' && data.status === "ZERO_RESULTS") {
            return await checkStreetView(lat, lng, radius, 'default');
        }

        if (data.status === "OVER_QUERY_LIMIT" || data.status === "REQUEST_DENIED") {
            console.error(`Street View API Error: ${data.status} - ${data.error_message || ''}`);
        } else if (data.status !== "ZERO_RESULTS") {
            console.warn(`Street View not found for ${lat},${lng}: ${data.status}`);
        }

        return { ok: false };
    } catch (err) {
        console.error("Street View check error:", err);
        return { ok: false };
    }
}

export function findStreetView(panorama: any, pos: { lat: number; lng: number }, google: any, callback: (pos: { lat: number; lng: number }) => void) {
    const service = new google.maps.StreetViewService();

    // First try to find official outdoor imagery
    service.getPanorama({ location: pos, radius: 1000, source: 'outdoor' }, (data: any, status: string) => {
        if (status === 'OK' && data.location && data.location.latLng) {
            const finalPos = {
                lat: data.location.latLng.lat(),
                lng: data.location.latLng.lng()
            };
            panorama.setPosition(finalPos);
            callback(finalPos);
        } else {
            // Fallback to 'default' (user-contributed photospheres, third-party lines)
            let checkRadius = 1000;
            let currentPos = { ...pos };
            let attempts = 0;

            const tryDefault = () => {
                service.getPanorama({ location: currentPos, radius: checkRadius, source: 'default', preference: google.maps.StreetViewPreference.BEST }, (fallbackData: any, fallbackStatus: string) => {
                    if (fallbackStatus === 'OK' && fallbackData.location && fallbackData.location.latLng) {
                        const finalPos = { lat: fallbackData.location.latLng.lat(), lng: fallbackData.location.latLng.lng() };

                        // Check if it's a movable Street View (has directional links)
                        if (fallbackData.links && fallbackData.links.length > 0) {
                            panorama.setPosition(finalPos);
                            callback(finalPos);
                        } else if (attempts < 15) {
                            attempts++;
                            checkRadius = 5000;
                            // Add a random 500m-2km jitter to escape the indoor/static sphere
                            const angle = Math.random() * Math.PI * 2;
                            const dist = 0.01 + Math.random() * 0.02;
                            currentPos = { lat: pos.lat + Math.cos(angle) * dist, lng: pos.lng + Math.sin(angle) * dist };
                            tryDefault();
                        } else {
                            // Give up and accept static sphere after max retries
                            panorama.setPosition(finalPos);
                            callback(finalPos);
                        }
                    } else if (attempts < 15) {
                        attempts++;
                        checkRadius = 5000;
                        const angle = Math.random() * Math.PI * 2;
                        const dist = 0.01 + Math.random() * 0.02;
                        currentPos = { lat: pos.lat + Math.cos(angle) * dist, lng: pos.lng + Math.sin(angle) * dist };
                        tryDefault();
                    } else {
                        callback(pos); // Ultimate failure, just return original request
                    }
                });
            };
            tryDefault();
        }
    });
}
