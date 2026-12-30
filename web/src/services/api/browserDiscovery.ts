import { DiscoveryService } from '../../../../server/src/discovery/service';
import { getPublicJson } from '../../../../server/src/discovery/transport';

export const browserDiscovery = new DiscoveryService(getPublicJson);
