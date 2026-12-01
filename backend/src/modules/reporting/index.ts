/**
 * Public API of the `reporting` module.
 *
 * Only the Nest module class is exported. The summary query service stays
 * private: reports are reached over HTTP so that the capability guard applies
 * to every read, and importing the service directly would bypass it.
 */
export { ReportingModule } from './reporting.module';
