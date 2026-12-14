/** @type {import('next').NextConfig} */
const nextConfig = {
  async rewrites() {
    return {
      // Las landings son HTML estáticos servidos desde public/. Los rewrites se
      // resuelven antes que el filesystem.
      beforeFiles: [
        // Home: página personal de Valentina (programas, historia, testimonios).
        { source: "/", destination: "/inicio.html" },
        // Landing del evento con la venta de entradas.
        { source: "/estoy-para-mas", destination: "/index.html" },
        // Casting de la serie de Estoy Para Más (inscripción vía Google Forms).
        { source: "/casting", destination: "/casting.html" },
        // Para quienes quieren ser parte del evento: ponentes, mesa redonda y sponsors.
        { source: "/sumate", destination: "/sumate.html" },
        // Legales.
        { source: "/terminos", destination: "/terminos.html" },
        { source: "/privacidad", destination: "/privacidad.html" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/assets/img/:path*",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=31536000, immutable",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
