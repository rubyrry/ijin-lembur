import express from 'express'
import cors from 'cors'
import dotenv from 'dotenv'
import routes from './src/routes.js'
import { errorHandler } from './src/middleware/errorHandler.js'
import { mulaiSchedulerReminderEmail } from './src/services/emailReminderService.js'

dotenv.config()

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

app.use('/api', routes)

// 404
app.use((req, res) => {
    res.status(404).json({ success: false, message: `Endpoint ${req.method} ${req.originalUrl} tidak ditemukan` })
})

app.use(errorHandler)

app.listen(PORT, () => {
    console.log(`🚀 API SIP (Sistem Izin Pegawai) -> http://localhost:${PORT}/api`)
    mulaiSchedulerReminderEmail()
})
