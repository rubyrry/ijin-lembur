import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import routes from './src/routes.js'
import { errorHandler } from './src/middleware/errorHandler.js'

dotenv.config()

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = process.env.PORT || 4010

app.use(
    cors({
        origin: (process.env.CORS_ORIGIN || 'http://localhost:5190').split(','),
        credentials: true,
    })
)
app.use(express.json({ limit: '10mb' }))
app.use(express.urlencoded({ extended: true, limit: '10mb' }))

// Lampiran pengajuan izin (surat / foto sakit) — dapat diteruskan via WhatsApp.
const uploadDir = path.resolve(__dirname, process.env.UPLOAD_DIR || './uploads')
fs.mkdirSync(uploadDir, { recursive: true })
app.use('/lampiran', express.static(uploadDir))

app.use('/api', routes)

// 404
app.use((req, res) => {
    res.status(404).json({ success: false, message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan` })
})

app.use(errorHandler)

app.listen(PORT, () => {
    console.log(`🚀 API Ijin & Lembur -> http://localhost:${PORT}/api`)
})
