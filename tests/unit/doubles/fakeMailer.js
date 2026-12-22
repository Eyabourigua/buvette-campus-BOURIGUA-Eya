// Fake e-mail sender: records every call, and can simulate a failure.
function createFakeMailer({ fails = false } = {}) {
  return {
    send: jest.fn(async () => {
      if (fails) {
        throw new Error('SMTP server down');
      }
    }),
  };
}

module.exports = { createFakeMailer };