import { createServer } from '../server.js';
import { createRouteAdapter } from '../serverless/route-adapter.js';

// One application and database pool per warm function instance.
const application = createServer();
export default createRouteAdapter(application);
