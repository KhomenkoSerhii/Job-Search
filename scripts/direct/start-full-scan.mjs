// Starts only the persisted full vacancy scan. API launches --scan-only worker.
import { readFile } from 'node:fs/promises';
const token=(await readFile('.direct/access.key','utf8')).trim();
const r=await fetch('http://localhost:3000/api/direct',{method:'POST',headers:{'Content-Type':'application/json','x-direct-token':token},body:JSON.stringify({action:'full_start'})});
const data=await r.json();if(!r.ok)throw new Error(data.error);console.log('Full vacancy scan started. No applications will be sent.');
