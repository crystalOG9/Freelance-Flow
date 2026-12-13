import { useContext } from 'react';
import { ToastContext } from './toastContextInstance';

export function useToast() {
  return useContext(ToastContext);
}
