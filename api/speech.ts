import { handleSpeech } from '../server/handlers.ts'

export default { fetch(request: Request) { return handleSpeech(request) } }
