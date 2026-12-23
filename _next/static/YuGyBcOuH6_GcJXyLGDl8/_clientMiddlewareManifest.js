self.__MIDDLEWARE_MATCHERS = [
  {
    "regexp": "^\\/ChainProof(?:\\/(_next\\/data\\/[^/]{1,}))?(?:\\/((?!_next\\/static|_next\\/image|favicon.ico|icon-|logo-|apple-touch-icon|techmines-|manifest.json).*))(\\.json|\\.rsc|\\.segments\\/.+\\.segment\\.rsc)?[\\/#\\?]?$",
    "originalSource": "/((?!_next/static|_next/image|favicon.ico|icon-|logo-|apple-touch-icon|techmines-|manifest.json).*)"
  }
];self.__MIDDLEWARE_MATCHERS_CB && self.__MIDDLEWARE_MATCHERS_CB()