// ES-509: permiso `insights_chat` (usar lo escrito en «Hablar» para proponer respaldos). Reutiliza el cliente de permisos por fuente del puente (ES-121): mismo propósito, mismo servidor.
import { readPermissions, setPermission } from '../../bridge/insightsApi'

type Opts = { baseUrl: string; token: string; signal?: AbortSignal }
export const listPermissions = (opts: Opts) => readPermissions(opts)
export const grantPermission = (opts: Opts) => setPermission(opts, 'chat', true)
