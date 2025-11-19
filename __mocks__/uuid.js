module.exports = {
  v4: jest.fn(() => 'mock-uuid-v4'),
  validate: jest.fn(() => true),
  parse: jest.fn(),
  stringify: jest.fn(),
};
