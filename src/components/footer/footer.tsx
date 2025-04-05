import Image from 'next/image';

export const Footer = () => {
  return (
    <footer className="flex justify-between flex-row items-center h-16 text-white px-4">
      <Image src="/powered-by-strava.png" alt="Powered by Strava" width={200} height={50} />
      <p>&copy; 2025 vroom-vroom</p>
    </footer>
  );
}