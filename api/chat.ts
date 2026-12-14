import { handle } from '../server/handlers'

export default { fetch(request: Request) { return handle('chat', request) } }
