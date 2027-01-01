export const onRequest = (context: {
  request: Request;
  next: () => Promise<Response>;
}): Response | Promise<Response> => {
  const url = new URL(context.request.url);
  if (url.hostname === 'simready.hasanyahsi.com') {
    url.hostname = 'atelier.hasanyahsi.com';
    return Response.redirect(url.toString(), 301);
  }
  return context.next();
};
