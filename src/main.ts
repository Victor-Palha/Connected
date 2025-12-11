import { DatabaseClient } from "./database/sql";
import { RedisClient } from "./database/redis";
import type { CamModel } from "./database/model/Cam";
import { mkdirSync, existsSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import type { WorkerMessage } from "./stream/stream-worker";

export const databaseClient = new DatabaseClient();
export const redisClient = new RedisClient();
await databaseClient.connect();
await redisClient.connect();

const allCams = await databaseClient.allCams();

function startCameraWorker(config: CamModel) {
    if (!existsSync(`output/${config.id}`)) {
        mkdirSync(`output/${config.id}`, { recursive: true });
        console.log(`[MAIN] Diretório criado: output/${config.id}`);
    }

    const worker = new Worker(new URL('./stream/stream-worker.ts', import.meta.url));

    worker.postMessage(config);

    worker.on('message', (msg: WorkerMessage) => {
        switch (msg.type) {
            case 'LOG':
                console.log(`[WORKER ${config.id}] ${msg.message}`);
                break;
            case 'STATUS':
                console.log(`[WORKER ${config.id}] ${msg.message}`);
                break;
            case 'ERROR':
                console.error(`[WORKER ${config.id} ERROR] ${msg.message}`, msg.data || '');
                break;
            default:
                console.log(`[WORKER ${config.id}] Mensagem desconhecida:`, msg);
        }
    });

    worker.on('error', (err: Error) => {
        console.error(`[WORKER ${config.id} CRITICAL] Worker crashed:`, err);
    });

    worker.on('exit', (code: number) => {
        if (code !== 0) {
            console.warn(`[WORKER ${config.id} EXIT] Worker finalizou com código ${code}.`);
        } else {
            console.log(`[WORKER ${config.id} EXIT] Worker finalizou.`);
        }
    });

    console.log(`[MAIN] Worker para ${config.id} iniciado.`);
}

console.log(`[MAIN] Iniciando ${allCams.length} workers...`);
allCams.forEach(startCameraWorker);