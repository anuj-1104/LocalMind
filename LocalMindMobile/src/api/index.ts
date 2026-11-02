/** Central API barrel export. */
export {apiClient, ApiError, toUserFacingError, unwrap, isNetworkError, isEndpointMissing} from './client';
export {AuthApi, HealthApi} from './authApi';
export {ConversationApi, sendChatMessage, streamChat} from './chat';
export {DocumentApi, UploadCancelledError} from './documentApi';
export {WorkspaceApi} from './workspaceApi';
export {SearchApi} from './search';
export {MobileApi, VoiceApi} from './mobileApi';
export {AdminApi, MonitoringApi} from './monitoring';
export {AiApi} from './ai';
