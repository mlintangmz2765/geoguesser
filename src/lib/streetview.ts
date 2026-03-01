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
            const isGoogleImage = data.copyright && data.copyright.includes('Google');
            if (!isGoogleImage) {
                return { ok: false };
            }

            return {
                ok: true,
                lat: data.location.lat,
                lng: data.location.lng
            };
        }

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
    const geocoder = new google.maps.Geocoder();

    const getCountry = (latLng: any): Promise<string | null> => {
        return new Promise((resolve) => {
            geocoder.geocode({ location: latLng }, (results: any, status: string) => {
                if (status === 'OK' && results && results.length > 0) {
                    for (const component of results[0].address_components) {
                        if (component.types.includes('country')) {
                            resolve(component.short_name);
                            return;
                        }
                    }
                }
                resolve(null);
            });
        });
    };

    getCountry(pos).then(originalCountry => {
        service.getPanorama({ location: pos, radius: 1000, source: 'outdoor' }, (data: any, status: string) => {
            const isGoogle = data && data.copyright && data.copyright.includes('Google');

            if (status === 'OK' && isGoogle && data.location && data.location.latLng) {
                const finalPos = {
                    lat: data.location.latLng.lat(),
                    lng: data.location.latLng.lng()
                };
                panorama.setPosition(finalPos);
                callback(finalPos);
            } else {
                let checkRadius = 1000;
                let currentPos = { ...pos };
                let attempts = 0;
                let firstStaticPos: { lat: number; lng: number } | null = null;

                const tryDefault = () => {
                    service.getPanorama({ location: currentPos, radius: checkRadius, source: 'default', preference: google.maps.StreetViewPreference.BEST }, async (fallbackData: any, fallbackStatus: string) => {
                        const fallbackIsGoogle = fallbackData && fallbackData.copyright && fallbackData.copyright.includes('Google');
                        const isOk = fallbackStatus === 'OK' && fallbackIsGoogle && fallbackData.location && fallbackData.location.latLng;
                        const isValidMovable = isOk && fallbackData.links && fallbackData.links.length > 0;

                        if (isOk && !firstStaticPos) {
                            const sc = await getCountry(fallbackData.location.latLng);
                            if (!originalCountry || sc === originalCountry) {
                                firstStaticPos = { lat: fallbackData.location.latLng.lat(), lng: fallbackData.location.latLng.lng() };
                            }
                        }

                        if (isValidMovable) {
                            const cc = await getCountry(fallbackData.location.latLng);
                            if (!originalCountry || cc === originalCountry) {
                                const finalPos = { lat: fallbackData.location.latLng.lat(), lng: fallbackData.location.latLng.lng() };
                                panorama.setPosition(finalPos);
                                callback(finalPos);
                                return;
                            }
                        }

                        if (attempts < 20) {
                            attempts++;
                            checkRadius = 50000;
                            const angle = Math.random() * Math.PI * 2;
                            const dist = 0.05 + Math.random() * 0.15;
                            currentPos = { lat: pos.lat + Math.cos(angle) * dist, lng: pos.lng + Math.sin(angle) * dist };
                            tryDefault();
                        } else {
                            const finalPos = firstStaticPos || pos;
                            panorama.setPosition(finalPos);
                            callback(finalPos);
                        }
                    });
                };
                tryDefault();
            }
        });
    });
}
