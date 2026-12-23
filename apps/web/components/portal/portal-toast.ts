import { toast as sonner, type ExternalToast } from 'sonner';

// The portal's pop-ups, at the top centre: the app shows them at the top
// right, where the branch editor's Save button is, and they covered it
// after each save. The rest of the site keeps the app's position.
const PORTAL: ExternalToast = { position: 'top-center' };

export const toast = {
  success: (message: string) => sonner.success(message, PORTAL),
  error: (message: string) => sonner.error(message, PORTAL),
};
