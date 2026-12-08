export interface Config { databaseUrl:string; origin:string; csrfSecret:string; secureCookie:boolean; staticFiles:boolean }
export function config():Config {
 const databaseUrl=process.env.DATABASE_URL, origin=process.env.APP_ORIGIN, csrfSecret=process.env.CSRF_SECRET;
 if(!databaseUrl||!origin||!csrfSecret||csrfSecret.length<32) throw Error('Configuración local incompleta.');
 const secureCookie=process.env.COOKIE_SECURE==='true';
 if(process.env.NODE_ENV==='production' && (!secureCookie||!origin.startsWith('https://'))) throw Error('Producción exige HTTPS y cookie Secure.');
 return {databaseUrl,origin:new URL(origin).origin,csrfSecret,secureCookie,staticFiles:true};
}
