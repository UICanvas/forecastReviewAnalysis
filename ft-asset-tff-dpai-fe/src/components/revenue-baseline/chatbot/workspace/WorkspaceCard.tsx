import React from "react";
import { Link } from "@carbon/react";
import { Launch } from "@carbon/icons-react";
import type { ChatInstance } from "@carbon/ai-chat";
import { PanelType } from "@carbon/ai-chat";
import "./WorkspaceCard.scss";

interface WorkspaceCardProps {
  title: string;
  description: string;
  workspaceId: string;
  workspaceType: string;
  additionalData?: any;
  instance: ChatInstance;
}

const WorkspaceCard: React.FC<WorkspaceCardProps> = ({
  title,
  description,
  workspaceId,
  workspaceType,
  additionalData,
  instance,
}) => {
  const handleOpenWorkspace = (e: React.MouseEvent) => {
    e.preventDefault();
    console.log("Opening workspace:", {
      workspaceId,
      workspaceType,
      additionalData,
    });

    // Open the workspace panel using the customPanels API
    const panel = instance.customPanels?.getPanel(PanelType.WORKSPACE);
    if (panel) {
      panel.open({
        workspaceId,
        additionalData: {
          type: workspaceType,
          ...additionalData,
        },
      });
    } else {
      console.error("Workspace panel not found");
    }
  };

  // Derive workspace title from the first bold text in the markdown,
  // mirroring the same logic used in WorkspaceExample for the panel header.
  const workspaceTitle = (() => {
    const markdown: string = additionalData?.markdown ?? "";
    const boldMatch = markdown.match(/\*\*([^*]+)\*\*/);
    return boldMatch ? boldMatch[1] : title;
  })();

  // Format the creation date
  const createdDate = additionalData?.timestamp
    ? new Date(additionalData.timestamp).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : new Date().toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });

  return (
    <div className="workspace-card">
      <div className="workspace-card__header">
        <h4 className="workspace-card__title">{title}</h4>
      </div>
      <div className="workspace-card__body">
        <p className="workspace-card__workspace-id">{workspaceTitle}</p>
        <p className="workspace-card__created">Created on: {createdDate}</p>
      </div>
      <div className="workspace-card__footer">
        <Link
          href="#"
          onClick={handleOpenWorkspace}
          renderIcon={Launch}
          className="workspace-card__link"
        >
          View details
        </Link>
      </div>
    </div>
  );
};

export default WorkspaceCard;
