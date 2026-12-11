import { Platform } from 'react-native';
import WebModal from './LocationMapPickerModal.web';
import NativeModal from './LocationMapPickerModal.native';

const LocationMapPickerModal = Platform.OS === 'web' ? WebModal : NativeModal;

export default LocationMapPickerModal;
export { default as LocationMapPickerModalWeb } from './LocationMapPickerModal.web';
export { default as LocationMapPickerModalNative } from './LocationMapPickerModal.native';
