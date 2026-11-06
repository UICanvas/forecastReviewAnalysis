import { Modal } from "@carbon/react";
import "./InfoModal.scss"
import type { ForecastInformation } from "../../../types/globalTypes";

interface PropType {
    setShowInfoModal : any,
    forecastInfo: ForecastInformation
}

const InfoModal = ({setShowInfoModal, forecastInfo}:PropType) => {
    return (
        <div className="info-modal-component">
            <Modal
                aria-label="Modal content"
                modalHeading="Forecast Information"
                onRequestClose={()=>setShowInfoModal(false)}
                onRequestSubmit={function Zye() { }}
                onSecondarySubmit={function Zye() { }}
                open
                secondaryButtonText="Cancel"
                passiveModal={true}
            >

                <p>Forecast Date : {forecastInfo.forecast_date}</p>

                <p>Horizon : {forecastInfo.horizons[0].horizon} months ({forecastInfo.horizons[0].start_date} - {forecastInfo.horizons[0].end_date})</p>

                <p>Training Period : {forecastInfo.training_period}</p>

                <p>Model Id : {forecastInfo.model.id}</p>
            
            </Modal>
        </div>
    )
}

export default InfoModal;