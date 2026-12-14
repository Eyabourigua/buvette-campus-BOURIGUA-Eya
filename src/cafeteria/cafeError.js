/**
 * cafeError.js : une règle de gestion refuse la demande.
 * status est le code HTTP à renvoyer (400, 404 ou 409).
 */

class CafeError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'CafeError';
    this.status = status;
  }
}

module.exports = { CafeError };
