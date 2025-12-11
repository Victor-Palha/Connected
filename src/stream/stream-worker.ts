// prevents TS errors
declare var self: Worker;

import { spawn } from 'node:child_process';
import type { CamModel } from '../database/model/Cam';

export type WorkerMessage = {
    type: 'LOG' | 'ERROR' | 'STATUS';
    message: string;
    data?: any;
};

const postMessage = (message: WorkerMessage) => self.postMessage(message);

let config: CamModel | null = null;
let frameCounter = 0;

function handleFrame(frameBuffer: Buffer) {
    if (!config) return;

    frameCounter++;

    if (frameBuffer.length <= 1024) {
        postMessage({ type: 'LOG', message: `[${config.id}] Frame ignorado (tamanho pequeno): ${frameBuffer.length} bytes` });
        return;
    }

    if (frameCounter % config.frame_interval === 0) {
        const filename = `./output/${config.id}/${config.id}-${Date.now()}.jpg`;

        try {
            Bun.write(filename, frameBuffer);

            postMessage({
                type: 'STATUS',
                message: `✅ [SALVO] Frame ${frameCounter} salvo em: ${filename}.`,
                data: { filename, size: frameBuffer.length }
            });

        } catch (error) {
            postMessage({
                type: 'ERROR',
                message: `[ERRO AO SALVAR] Não foi possível salvar o arquivo ${filename}.`,
                data: error
            });
        }
    } else {
        postMessage({ type: 'LOG', message: `[${config.id}] Frame capturado: ${frameCounter}. Não salvo.` });
    }
}

function startStreamCapture() {
    if (!config) return;

    postMessage({ type: 'STATUS', message: `[FFMPEG] Tentando conectar à stream: ${config.url_stream}` });

    const ffmpegArgs = [
        '-i', config.url_stream,
        '-vcodec', 'mjpeg',
        '-q:v', '2',
        '-r', '1',
        '-f', 'image2pipe',
        '-'
    ];
    const ffmpeg = spawn('ffmpeg', ffmpegArgs);

    let frameBuffer = Buffer.alloc(0);
    const JPEG_START = Buffer.from([0xFF, 0xD8]);
    const JPEG_END = Buffer.from([0xFF, 0xD9]);

    if (ffmpeg.stdout) {
        ffmpeg.stdout.on('data', (chunk: Buffer) => {
            frameBuffer = Buffer.concat([frameBuffer, chunk]);

            while (true) {
                const endIndex = frameBuffer.indexOf(JPEG_END);

                if (endIndex > -1) {
                    const frameEndPos = endIndex + JPEG_END.length;
                    const frame = frameBuffer.subarray(0, frameEndPos);
                    handleFrame(frame);

                    frameBuffer = frameBuffer.subarray(frameEndPos);

                    const startIndex = frameBuffer.indexOf(JPEG_START);
                    if (startIndex > -1) {
                        frameBuffer = frameBuffer.subarray(startIndex);
                    } else {
                        frameBuffer = Buffer.alloc(0);
                        break;
                    }
                } else {
                    break;
                }
            }
        });
    }

    if (ffmpeg.stderr) {
        ffmpeg.stderr.on('data', (data) => {
            const log = data.toString();
            if (log.toLowerCase().includes('error') || log.toLowerCase().includes('failed')) {
                postMessage({ type: 'ERROR', message: `[FFMPEG LOG] ${config?.id}: ${log}` });
            }
        });
    }

    ffmpeg.on('close', (code) => {
        if (code !== 0) {
            postMessage({ type: 'ERROR', message: `[FFMPEG] Processo fechou com código ${code}. Reiniciando em 5s...` });
            setTimeout(startStreamCapture, 5000);
        } else {
            postMessage({ type: 'STATUS', message: `[FFMPEG] Processo terminou normalmente.` });
        }
    });

    ffmpeg.on('error', (err) => {
        postMessage({ type: 'ERROR', message: `[CRITICAL] Falha ao iniciar ffmpeg. Verifique a instalação.`, data: err });
    });
}

self.onmessage = (event) => {
    const initialConfig = event.data as CamModel;
    if (initialConfig && initialConfig.url_stream) {
        config = initialConfig;
        startStreamCapture();
    }
};