
import { spawn } from 'node:child_process';

const MJPEG_STREAM_URL = '';
let frameCounter = 0;
const FRAME_SAVE_INTERVAL = 1;

function handleFrame(frameBuffer: Buffer) {
    frameCounter++;

    if (frameBuffer.length <= 1024) {
        console.log(`[FRAME] Frame ignorado (tamanho pequeno): ${frameBuffer.length} bytes`);
        return;
    }

    if (frameCounter % FRAME_SAVE_INTERVAL === 0) {
        const filename = `${Date.now()}.jpg`;

        try {
            Bun.write(filename, frameBuffer);

            console.log(`✅ [SALVO] Frame ${frameCounter} salvo em: ${filename}. Tamanho: ${frameBuffer.length} bytes`);
        } catch (error) {
            console.error(`[ERRO AO SALVAR] Não foi possível salvar o arquivo ${filename}:`, error);
        }
    } else {
        console.log(`[FRAME] Frame capturado: ${frameCounter}. Não salvo.`);
    }
}

function startStreamCapture() {
    console.log(`[FFMPEG] Tentando conectar à stream MJPEG: ${MJPEG_STREAM_URL}`);
    const ffmpegArgs = [
        '-i', MJPEG_STREAM_URL,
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
                console.error(`[FFMPEG LOG ERROR]: ${log}`);
            }
        });
    }

    ffmpeg.on('close', (code) => {
        if (code !== 0) {
            console.error(`[FFMPEG ERROR] Processo ffmpeg fechou com código ${code}. Tentando reiniciar em 5 segundos...`);
            setTimeout(startStreamCapture, 5000);
        } else {
            console.log('[FFMPEG] Processo ffmpeg terminou normalmente.');
        }
    });

    ffmpeg.on('error', (err) => {
        console.error(`[FFMPEG CRITICAL ERROR] Falha ao iniciar o ffmpeg. Verifique se o ffmpeg está no PATH.`, err);
    });
}

startStreamCapture();