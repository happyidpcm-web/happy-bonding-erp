import { organizationStorage } from './organizationStorage';
export function businessName() { return organizationStorage.getItem('business_name') || 'ERP'; }
export function businessPrefix() { return organizationStorage.getItem('business_prefix')?.split('/')[0] || 'INV'; }
export function isHappyBonding() { return businessName().toLowerCase().startsWith('happy bonding'); }
