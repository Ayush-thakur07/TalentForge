import SidebarNavigation from "./SidebarNavigation";
import UpgradeCard from "./UpgradeCard";
import "./Sidebar.css";

function Sidebar({ sidebarOpen, onNavigate })
{
    return(
        <aside className={`sidebar ${sidebarOpen ? "open" : "closed"}`}>

            <SidebarNavigation onNavigate={onNavigate} />

            <UpgradeCard />


        </aside>
    );
}

export default Sidebar;