import { Button } from "@carbon/react";
import { useNavigate } from "react-router-dom";
import "./PageNotFound.scss";

const PageNotFound = () => {
  const navigate = useNavigate();

  return (
    <div className="page-not-found">
      <div className="page-not-found__content">
        <h1 className="page-not-found__code">404</h1>
        <h2 className="page-not-found__title">Page Not Found</h2>
        <p className="page-not-found__description">
          Sorry, the page you're looking for doesn't exist or has been moved.
        </p>
        <Button
          kind="primary"
          onClick={() => navigate("/")}
          className="page-not-found__button"
        >
          Go Home
        </Button>
      </div>
    </div>
  );
};

export default PageNotFound;
