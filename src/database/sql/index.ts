import { Client } from 'pg';
import { type CamModel } from '../model/Cam';

const config = {
  user: 'monkey_watcher',
  host: 'localhost',
  database: 'connected_db',
  password: 'banana123',
  port: 5432,
};

export class DatabaseClient {
  private client: Client;

  constructor() {
    this.client = new Client(config);
  }

  public async connect() {
    try {
      await this.client.connect();
      console.log('✅ Conectado ao PostgreSQL com sucesso.');
      const createTablesQuery = `
                CREATE TABLE IF NOT EXISTS cams (
                    id SERIAL PRIMARY KEY,
                    url_stream VARCHAR(255) NOT NULL UNIQUE,
                    frame_interval SMALLINT NOT NULL,
                    batch_size SMALLINT NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                );
            `;
      await this.client.query(createTablesQuery);
      const defaultCamQuery = `
                INSERT INTO cams (url_stream, frame_interval, batch_size)
                VALUES ('http://108.41.24.124/mjpg/video.mjpg', 1, 60)
                ON CONFLICT (url_stream) DO NOTHING;
            `;
      const secondaryCamQuery = `
                INSERT INTO cams (url_stream, frame_interval, batch_size)
                VALUES ('http://200.107.234.131/mjpg/video.mjpg', 1, 60)
                ON CONFLICT (url_stream) DO NOTHING;
            `;
      await this.client.query(defaultCamQuery);
      await this.client.query(secondaryCamQuery);
    } catch (err) {
      console.error('❌ Erro ao conectar ao PostgreSQL:', err);
    }
  }

  public async allCams() {
    const res = await this.client.query<CamModel>('SELECT * FROM cams;');
    return res.rows;
  }

  public async close() {
    await this.client.end();
    console.log('🔌 Conexão com PostgreSQL encerrada.');
  }
}