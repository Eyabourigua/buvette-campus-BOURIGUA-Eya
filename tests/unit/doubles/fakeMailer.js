/**
 * fakeMailer.js : faux envoi d'e-mail (double de test).
 * send est un jest.fn() : on peut vérifier les e-mails « envoyés » ou simuler une panne.
 */

function createFakeMailer({ fails = false } = {}) {
  return {
    send: jest.fn(async () => {
      if (fails) {
        throw new Error('Serveur SMTP indisponible');
      }
    }),
  };
}

module.exports = { createFakeMailer };
