import { handle } from '../server/handlers.ts'

export default { fetch(request: Request) { return handle('transcribe', request) } }
