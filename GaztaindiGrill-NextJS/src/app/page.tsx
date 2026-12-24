import Head from 'next/head'
import { Link } from 'next-view-transitions'

export default function Home() {
  return (
    <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
      <Head>
        <title>Gaztaindi Grill - Panela</title>
        <meta name="description" content="Gaztaindi parrillak kontrolatzeko sistema" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>
      
      <main className="max-w-4xl mx-auto">
        {/* Título Principal */}
        <div className="text-center mb-12">
          <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">
            Gaztaindi Grill
          </h1>
          <p className="mt-2 text-sm text-gray-500">Kudeaketa panela</p>
        </div>
        
        {/* Contenedor de las tarjetas en Grid */}
        <nav className="grid grid-cols-1 md:grid-cols-2 gap-6">
          
          {/* Tarjeta: Control de Parrillas */}
          <div className="bg-card rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50/50 border-b border-gray-50">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Kontrol operatiboa</h2>
            </div>
            <div className="p-6 flex flex-col gap-3">
              <Link 
                href="/control" 
                className="block w-full text-center px-4 py-2.5 bg-slate-800 text-white dark:text-gray-50 rounded-lg hover:bg-slate-700 transition-colors font-medium"
              >
                Kontrol orokorra
              </Link>
            </div>
          </div>

          {/* Tarjeta: Modos */}
          <div className="bg-card rounded-xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50/50 border-b border-gray-50">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Ezarpenak</h2>
            </div>
            <div className="p-6 flex flex-col justify-center h-[calc(100%-3.5rem)]">
              <Link 
                href="/mode" 
                className="block w-full text-center px-4 py-2.5 border border-indigo-200 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-500/25 transition-colors font-medium"
              >
                Moduak kudeatu
              </Link>
            </div>
          </div>

          {/* Tarjeta: Programas (Ocupa las dos columnas en pantallas grandes) */}
          <div className="bg-card rounded-xl shadow-sm border border-gray-100 overflow-hidden md:col-span-2">
            <div className="px-6 py-4 bg-gray-50/50 border-b border-gray-50">
              <h2 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Programen kudeaketa</h2>
            </div>
            <div className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Link 
                href="/programs/list" 
                className="block text-center px-4 py-3 border border-gray-200 text-gray-700 rounded-lg hover:bg-gray-50 hover:shadow-sm transition-all"
              >
                Zerrenda
              </Link>
              <Link 
                href="/programs/create" 
                className="block text-center px-4 py-3 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors font-medium"
              >
                + Programa sortu
              </Link>
              <Link 
                href="/programs/debug" 
                className="block text-center px-4 py-3 border border-red-100 dark:border-red-500/30 text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-500/15 rounded-lg hover:bg-red-100 dark:hover:bg-red-500/25 transition-colors"
              >
                Araztu
              </Link>
            </div>
          </div>

        </nav>
      </main>
    </div>
  );
}