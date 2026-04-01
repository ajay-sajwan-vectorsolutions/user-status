export const authentication = {
  getSession: jest.fn()
};
export const workspace = {
  getConfiguration: jest.fn().mockReturnValue({ get: jest.fn().mockReturnValue('') })
};
export const window = {
  showErrorMessage: jest.fn()
};
export const Uri = {
  joinPath: jest.fn(),
  file: jest.fn()
};
