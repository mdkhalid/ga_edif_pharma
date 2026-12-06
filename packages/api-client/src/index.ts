/**
 * @medichain/api-client
 *
 * The typed client the website, admin portal and mobile app consume. Generated
 * from `backend/openapi.json` — `src/generated/schema.ts` is machine-written and
 * must never be hand-edited.
 *
 * Regenerate after any contract change:
 *
 *   npm run openapi:generate --workspace=@medichain/backend
 *   npm run generate --workspace=@medichain/api-client
 */

export {
  createApiClient,
  unwrap,
  unwrapPage,
  unwrapText,
  unwrapVoid,
  type ApiClientOptions,
  type MediChainClient,
} from './client';
export { ApiError, toApiError } from './error';

/*
 * One factory per backend module, each a thin typed layer over the generated
 * client.
 *
 * They exist for two things the generated client cannot know. First, the
 * `{ data: … }` success envelope: controllers author it themselves, so it is not
 * in the spec and `unwrap` has to unwrap it. Second, the response body types:
 * the spec models request DTOs only, so response shapes are declared once in
 * `@medichain/shared-types` and both sides of the wire compile against them.
 */

export {
  createAuthApi,
  type AuthApi,
  type LoginRequest,
  type OtpRequestResult,
  type PasswordResetResult,
  type RegisterRequest,
  type RegisterResult,
} from './endpoints/auth';
// Re-export the auth response shapes so consumers do not need a second import
// from `@medichain/shared-types` for the login/MFA contract.
export type {
  LoginResponse,
  MfaChallenge,
  MfaEnabledResult,
  MfaEnrollmentResult,
  MfaSetupResult,
  SignInResult,
  SignInSuccess,
} from '@medichain/shared-types';
export {
  createCatalogApi,
  type CatalogApi,
  type CreateProductRequest,
  type ListProductsOptions,
  type UpdateProductRequest,
} from './endpoints/catalog';
export {
  createSearchApi,
  type SearchApi,
  type SearchProductsOptions,
} from './endpoints/search';
export {
  createCartApi,
  type AddCartItemRequest,
  type CartApi,
} from './endpoints/cart';
export {
  createOrdersApi,
  type ListOrdersOptions,
  type OrdersApi,
  type PlaceOrderRequest,
} from './endpoints/orders';
export {
  createInvoicesApi,
  type CancelInvoiceRequest,
  type InvoicesApi,
  type IssueInvoiceRequest,
  type ListInvoicesOptions,
} from './endpoints/invoices';
export {
  createOnboardingApi,
  type OnboardingApi,
  type ReviewApplicationRequest,
  type SubmitApplicationRequest,
} from './endpoints/onboarding';
export {
  createSchemesApi,
  type CreateSchemeRequest,
  type ListSchemesOptions,
  type SchemesApi,
  type UpdateSchemeRequest,
} from './endpoints/schemes';
export {
  createNotificationTemplatesApi,
  type NotificationTemplatesApi,
  type UpsertNotificationTemplateRequest,
} from './endpoints/notification-templates';
export {
  createPriceListsApi,
  type ListPriceListsOptions,
  type PriceListsApi,
} from './endpoints/price-lists';
export {
  createStockApi,
  type ListStockOptions,
  type StockApi,
} from './endpoints/stock';
export {
  createCreditApi,
  type CreditApi,
  type ListCreditOptions,
} from './endpoints/credit';
export {
  createPrescriptionsApi,
  type CreatePrescriptionRequest,
  type ListPrescriptionsOptions,
  type PrescriptionsApi,
  type VerifyPrescriptionRequest,
} from './endpoints/prescriptions';
export {
  createPaymentsApi,
  type CreatePaymentRequest,
  type ListPaymentsOptions,
  type PaymentWebhookRequest,
  type PaymentsApi,
  type RefundPaymentRequest,
} from './endpoints/payments';
export {
  createAuditApi,
  type AuditApi,
  type ListAuditLogOptions,
} from './endpoints/audit';
export {
  createUsersApi,
  createRolesApi,
  type UsersApi,
  type RolesApi,
  type ListUsersOptions,
  type ListRolesOptions,
} from './endpoints/users-roles';
export {
  createReportsApi,
  type ReportsApi,
  type SummaryReportOptions,
} from './endpoints/reports';
export {
  createJobsApi,
  type JobsApi,
  type ListJobsOptions,
} from './endpoints/jobs';
export {
  createPricingApi,
  type PricingApi,
} from './endpoints/pricing';
export {
  createReturnsApi,
  type ReturnsApi,
  type ListReturnsOptions,
} from './endpoints/returns';
export {
  createLogisticsApi,
  type LogisticsApi,
  type ListShipmentsOptions,
} from './endpoints/logistics';
export {
  createSupportApi,
  type SupportApi,
  type ListSupportTicketsOptions,
} from './endpoints/support';
export {
  createAdminAiApi,
  type AdminAiApi,
  type SetProviderKeyRequest,
  type UpdateAiConfigRequest,
} from './endpoints/admin-ai';
