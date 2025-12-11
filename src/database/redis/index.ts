import { createClient, type RedisClientType } from 'redis';

const redisConfig = {
    url: 'redis://localhost:6379',
};

export class RedisClient {
    private client: RedisClientType;

    constructor() {
        this.client = createClient(redisConfig) as RedisClientType;

        this.client.on('error', (err) => {
            console.error('❌ Erro do Cliente Redis:', err);
        });
    }

    async connect(): Promise<void> {
        try {
            await this.client.connect();
            console.log('✅ Conectado ao Redis com sucesso.');
        } catch (err) {
            console.error('❌ Erro ao conectar ao Redis:', err);
        }
    }

    async close(): Promise<void> {
        await this.client.quit();
        console.log('🔌 Conexão com Redis encerrada.');
    }
}