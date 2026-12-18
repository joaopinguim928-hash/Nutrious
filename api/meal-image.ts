import { handleMealImage } from '../server/handlers.ts'

export default { fetch(request: Request) { return handleMealImage(request) } }
