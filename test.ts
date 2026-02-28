import dotenv from 'dotenv';
dotenv.config({ path: '.env' });

import { POST } from './src/app/api/game/new/route';
import jwt from 'jsonwebtoken';

const token = jwt.sign({ id: 1 }, process.env.JWT_SECRET as string);

async function run() {
    const req = new Request('http://localhost:3000/api/game/new', {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            region_type: 'country',
            region_value: 'China',
            countryIso: 'CN',
            total_rounds: 1
        })
    });

    const res = await POST(req);
    console.log("Status:", res.status);
    console.log("Body:", await res.json());
}
run();
