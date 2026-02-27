export function findStreetView(
    pano: any,
    pos: { lat: number; lng: number },
    google: any,
    attempt = 0
) {
    const radii = [50000, 100000, 250000, 500000];
    const svService = new google.maps.StreetViewService();

    const radius = attempt < radii.length ? radii[attempt] : radii[radii.length - 1];
    const searchPos = attempt < radii.length
        ? pos
        : randomOffset(pos, 25 * (attempt + 1), attempt);

    svService.getPanorama(
        {
            location: searchPos,
            radius,
            preference: google.maps.StreetViewPreference.BEST,
            source: google.maps.StreetViewSource.OUTDOOR
        },
        (data: any, status: any) => {
            if (status === 'OK' && data?.location?.latLng) {
                pano.setPosition(data.location.latLng);
                const heading = (pos.lat * 1000 + pos.lng * 1000) % 360;
                pano.setPov({ heading, pitch: 0 });
            } else if (attempt < 8) {
                const offsetPos = randomOffset(pos, 25 * (attempt + 1), attempt);
                return findStreetView(pano, offsetPos, google, attempt + 1);
            } else {
                const fallbacks = [
                    { lat: 48.8584, lng: 2.2945 },
                    { lat: 40.7580, lng: -73.9855 },
                    { lat: 35.6762, lng: 139.6503 },
                    { lat: -33.8568, lng: 151.2153 },
                    { lat: 51.5014, lng: -0.1419 },
                    { lat: -6.2088, lng: 106.8456 },
                ];
                const fallback = fallbacks[Math.floor((pos.lat + pos.lng) * 100) % fallbacks.length];
                pano.setPosition(fallback);
                pano.setPov({ heading: deterministicHeading(fallback.lat, fallback.lng), pitch: 0 });
            }
        }
    );
}

function deterministicHeading(lat: number, lng: number): number {
    const hash = Math.abs(Math.sin(lat * 12.9898 + lng * 78.233) * 43758.5453);
    return (hash % 360);
}

function randomOffset(pos: { lat: number, lng: number }, kmRange: number, seed: number) {
    const r = kmRange / 111.32;
    const lat = pos.lat || 0;
    const lng = pos.lng || 0;
    const angle = ((seed + Math.abs(lat * 100) + Math.abs(lng * 100)) * 137.508) % 360;
    const dist = r * (((seed + Math.floor(Math.abs(lat))) % 3 + 1) / 3);
    const dlat = dist * Math.cos(angle * Math.PI / 180);
    const dlng = dist * Math.sin(angle * Math.PI / 180) / Math.cos(lat * Math.PI / 180);
    return { lat: lat + dlat, lng: lng + dlng };
}
