import { Link, useLocation, useNavigate, useSearchParams as useQuery } from 'react-router-dom';

export default function DesktopLink({ href, ...props }: React.ComponentProps<'a'>) {
  const background = useLocation();
  return (
    <Link
      state={/^\/(members|import)\b/.test(href ?? '') ? { background } : undefined}
      to={href!}
      {...props}
    />
  );
}
export function usePathname() {
  return useLocation().pathname;
}
export function useSearchParams() {
  return useQuery()[0];
}
export function useRouter() {
  const push = useNavigate();
  return { push, replace: (to: string) => push(to, { replace: true }) };
}
