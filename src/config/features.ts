export const features = {
  editExisting: import.meta.env.VITE_FEATURE_EDIT_EXISTING === 'true',
  commands: import.meta.env.VITE_FEATURE_COMMANDS !== 'false',
  flow: import.meta.env.VITE_FEATURE_FLOW !== 'false',
  pickerSearch: import.meta.env.VITE_FEATURE_PICKER_SEARCH !== 'false',
  menuTree: import.meta.env.VITE_FEATURE_MENU_TREE !== 'false',
  menuShowUnsupported: import.meta.env.VITE_MENU_SHOW_UNSUPPORTED === 'true',
}
