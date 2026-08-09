import Link from "next/link";

const FooterLink = ({ text, linkText, href }: FooterLinkProps) => (
    <p className="text-sm text-gray-500 text-center pt-4">
        {text}{' '}
        <Link href={href} className="auth-footer-note">
            {linkText}
        </Link>
    </p>
);

export default FooterLink;
