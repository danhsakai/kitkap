export function serializeUser(user) {
  if (!user) {
    return null;
  }

  const { password_hash: _password, ...rest } = user;
  return rest;
}

export function serializeProject(project) {
  return project;
}

export function serializeCard(card) {
  return card;
}

export function serializeCollection(records) {
  return Array.isArray(records) ? records : [];
}
