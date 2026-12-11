export function requireAuth(request, response, next) {
  if (!request.session?.user) {
    return response.status(401).json({ message: 'Please sign in to continue.' });
  }
  request.auth = request.session.user;
  next();
}

export function allowRoles(...roles) {
  return (request, response, next) => {
    if (!request.auth || !roles.includes(request.auth.role)) {
      return response.status(403).json({ message: 'You do not have permission to access this page.' });
    }
    next();
  };
}

export function requireSuperAdmin(request, response, next) {
  if (request.auth?.role !== 'admin' || request.auth?.adminRole !== 'Super Admin') {
    return response.status(403).json({ message: 'This action is available to Super Admins only.' });
  }
  next();
}
